import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { datasetLabelText, isDatasetSample, labelNames } from "@/lib/nih-dataset.js";

describe("NIH label mapping", () => {
  it("maps dataset indexes to the published ChestX-ray14 names", () => {
    assert.deepEqual(labelNames([0, 7]), ["No Finding", "Pneumonia"]);
    assert.deepEqual(labelNames([1, 3]), ["Atelectasis", "Effusion"]);
  });

  it("drops indexes that are not in the label list", () => {
    assert.deepEqual(labelNames([7, 99, -1, "nope"]), ["Pneumonia"]);
    assert.deepEqual(labelNames(null), []);
    assert.deepEqual(labelNames("Pneumonia"), []);
  });

  it("describes stored labels as dataset text", () => {
    assert.equal(datasetLabelText({ dataset_labels: ["Mass", "Nodule"] }), "Mass, Nodule");
    assert.equal(datasetLabelText({ dataset_labels: [] }), "none listed");
    assert.equal(datasetLabelText({}), "none listed");
  });

  it("recognises only the NIH sample source", () => {
    assert.equal(isDatasetSample({ source: "nih_sample" }), true);
    assert.equal(isDatasetSample({ source: "dicom_upload", dataset_labels: ["Pneumonia"] }), false);
    assert.equal(isDatasetSample(null), false);
  });
});
