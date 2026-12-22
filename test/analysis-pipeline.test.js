import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { resetSecrets } from "@/lib/env.server.js";
import { canUseNihReferenceDemo, nihReferenceFindings, runAnalysisPipeline } from "@/lib/analysis.server.js";
import { modelByKey } from "@/lib/modalities.js";

function memoryStore(records) {
  const rows = {
    ImagingStudy: [],
    Patient: [],
    AnalysisRun: [],
    Lesion: [],
    Report: [],
    Notification: [],
    Comparison: [],
  };
  let seq = 0;
  for (const [name, list] of Object.entries(records)) rows[name].push(...list);

  const api = (name) => ({
    async get(id) {
      const row = rows[name].find((item) => item.id === id);
      if (!row) throw Object.assign(new Error(`missing ${name} ${id}`), { status: 404 });
      return row;
    },
    async filter(query = {}) {
      return rows[name].filter((row) => Object.entries(query).every(([key, value]) => row[key] === value));
    },
    async create(data) {
      const row = { id: `${name}-${++seq}`, ...data };
      rows[name].push(row);
      return row;
    },
    async update(id, patch) {
      const row = rows[name].find((item) => item.id === id);
      if (!row) throw new Error(`missing ${name} ${id}`);
      Object.assign(row, patch);
      return row;
    },
    async deleteMany(query = {}) {
      const kept = rows[name].filter((row) => !Object.entries(query).every(([key, value]) => row[key] === value));
      rows[name].length = 0;
      rows[name].push(...kept);
    },
  });

  return {
    rows,
    entities: new Proxy({}, { get: (_target, name) => api(name) }),
  };
}

function patient() {
  return { id: "patient-1", deidentified_id: "NIH-CXR-1" };
}

function study(overrides) {
  return {
    id: "study-1",
    patient_id: "patient-1",
    deidentified_id: "NIH-CXR-1",
    modality: "X-ray",
    study_date: "2026-01-15",
    slice_count: 1,
    file_uri: "private/image.jpg",
    file_name: "image.jpg",
    source: "dicom_upload",
    status: "uploaded",
    ...overrides,
  };
}

describe("NIH reference findings", () => {
  it("copies dataset labels and leaves every probability null", () => {
    const result = nihReferenceFindings(
      { dataset_labels: [" Effusion ", "", "Pneumonia"] },
      modelByKey("chest_xray"),
    );
    assert.deepEqual(result.findings.map((finding) => finding.label), ["Effusion", "Pneumonia"]);
    assert.ok(result.findings.every((finding) => finding.probability === null));
    assert.equal(result.model_version, "dataset-annotation");
    assert.deepEqual(result.lesions, []);
  });

  it("is only eligible for an unconfigured NIH chest X-ray", () => {
    const model = modelByKey("chest_xray");
    const nih = { source: "nih_sample", modality: "X-ray" };
    assert.equal(canUseNihReferenceDemo(nih, model, { configured: false }), true);
    assert.equal(canUseNihReferenceDemo(nih, model, { configured: true }), false);
    assert.equal(canUseNihReferenceDemo({ source: "dicom_upload" }, model, { configured: false }), false);
    assert.equal(canUseNihReferenceDemo(nih, modelByKey("chest_ct"), { configured: false }), false);
  });
});

describe("runAnalysisPipeline", () => {
  beforeEach(() => resetSecrets());

  it("records NIH reference labels when no X-ray URL is configured", async () => {
    const store = memoryStore({
      Patient: [patient()],
      ImagingStudy: [study({
        source: "nih_sample",
        study_date: "",
        dataset_sequence: 0,
        dataset_name: "NIH ChestX-ray14",
        dataset_labels: ["Effusion", "Pneumonia"],
      })],
    });

    const result = await runAnalysisPipeline(store, { id: "user-1" }, "study-1");

    assert.equal(result.ok, true);
    assert.equal(result.mode, "reference_demo");
    assert.equal(result.status, "review_required");
    assert.equal(store.rows.ImagingStudy[0].status, "analyzed");
    assert.equal(store.rows.Report.length, 1);
    const report = store.rows.Report[0];
    assert.match(report.title, /NIH reference labels/);
    assert.match(report.findings[0], /Public NIH ChestX-ray14 reference annotations/);
    assert.match(report.findings[0], /Effusion, Pneumonia/);
    assert.match(report.findings[0], /not model output/);
    assert.match(report.limitations, /No inference service read this image/);
    assert.match(report.impression, /not a diagnosis/i);
    assert.equal(report.inference_mode, "reference_demo");
    assert.deepEqual(report.score_rows, []);
    assert.match(report.findings[0], /No probability was assigned/);
    const run = store.rows.AnalysisRun[0];
    assert.equal(run.inference_mode, "reference_demo");
    assert.equal(run.findings.every((finding) => finding.probability === null), true);
  });

  it("keeps a custom upload fail-closed when no endpoint is configured", async () => {
    resetSecrets();
    const store = memoryStore({
      Patient: [patient()],
      ImagingStudy: [study({ dataset_labels: ["Pneumonia"] })],
    });

    const result = await runAnalysisPipeline(store, { id: "user-1" }, "study-1");

    assert.equal(result.ok, false);
    assert.equal(result.status, "not_configured");
    assert.match(result.error, /not configured/);
    assert.equal(store.rows.Report.length, 0);
    assert.equal(store.rows.Lesion.length, 0);
    assert.equal(store.rows.ImagingStudy[0].status, "validated");
    assert.equal(store.rows.AnalysisRun[0].status, "not_configured");
  });

  it("keeps chest CT fail-closed when no endpoint is configured", async () => {
    resetSecrets();
    const store = memoryStore({
      Patient: [patient()],
      ImagingStudy: [study({ modality: "CT", source: "dicom_upload" })],
    });

    const result = await runAnalysisPipeline(store, { id: "user-1" }, "study-1");

    assert.equal(result.ok, false);
    assert.equal(result.status, "not_configured");
    assert.match(result.error, /CT inference not configured/);
    assert.equal(store.rows.Report.length, 0);
  });

  it("stops MRI and PET/CT before producing findings", async () => {
    resetSecrets();
    for (const modality of ["MRI", "PET/CT"]) {
      const store = memoryStore({
        Patient: [patient()],
        ImagingStudy: [study({ modality })],
      });
      const result = await runAnalysisPipeline(store, { id: "user-1" }, "study-1");
      assert.equal(result.ok, false);
      assert.equal(result.status, "failed");
      assert.equal(store.rows.Report.length, 0);
      assert.match(result.error, /No imaging model is registered|not available yet/);
    }
  });
});
