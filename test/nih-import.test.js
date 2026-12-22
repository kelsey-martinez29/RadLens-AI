import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { serveStoredFile } from "@/lib/file-route.server.js";
import { importNihSamples } from "@/lib/nih-samples.server.js";
import { createMemoryStore } from "@/lib/record-store.js";
import { fileIdFromUri } from "@/lib/records-shared.js";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

function datasetRow(patientId, scanId, labels) {
  return {
    row: {
      patient_id: patientId,
      scan_id: scanId,
      age: 52,
      sex: "M",
      labels,
      image: { src: `https://example.test/nih/${patientId}/${scanId}.jpg` },
    },
  };
}

describe("NIH sample import", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("stores the dataset labels and image, then skips them on a second import", async () => {
    globalThis.fetch = async (url) => {
      const href = String(url);
      if (href.includes("datasets-server.huggingface.co")) {
        return new Response(JSON.stringify({
          rows: [
            datasetRow("1", 0, [3, 7]),
            datasetRow("1", 1, [0]),
            datasetRow("2", 0, [1]),
          ],
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (href.includes("example.test/nih/")) {
        // The public dataset viewer labels these JPEGs as a generic byte type.
        const type = href.endsWith("/0.jpg") ? "binary/octet-stream" : "application/octet-stream";
        return new Response(jpeg, { status: 200, headers: { "content-type": type } });
      }
      throw new Error(`unexpected fetch ${href}`);
    };

    const store = createMemoryStore();
    const first = await importNihSamples(store);
    assert.equal(first.importedPatients, 1);
    assert.equal(first.importedStudies, 2);
    assert.equal(first.errors.length, 0);

    const studies = await store.entities.ImagingStudy.filter({ dataset_patient_id: "1" });
    assert.equal(studies.length, 2);
    assert.equal(studies[0].study_date, "");
    assert.equal(studies[0].source, "nih_sample");
    const labeled = studies.find((study) => study.dataset_sequence === 0);
    assert.deepEqual(labeled.dataset_labels, ["Effusion", "Pneumonia"]);
    const file = await store.readFile(labeled.file_uri);
    assert.equal(file.bytes[0], 0xff);
    assert.equal(file.type, "image/jpeg");
    assert.match(labeled.file_name, /\.jpg$/);
    const response = await serveStoredFile(fileIdFromUri(labeled.file_uri), store);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    const other = studies.find((study) => study.dataset_sequence === 1);
    assert.equal((await store.readFile(other.file_uri)).type, "image/jpeg");

    const second = await importNihSamples(store);
    assert.equal(second.importedStudies, 0);
    assert.equal(second.skippedStudies, 2);
    assert.equal((await store.entities.ImagingStudy.list()).length, 2);
  });
});
