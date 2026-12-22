import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { createMemoryStore } from "@/lib/record-store.js";
import { openStore } from "@/lib/store.server.js";
import { runRecordQuery, storeUpload } from "@/lib/records-api.server.js";
import { rejectUpload } from "@/lib/uploads.js";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

describe("memory store", () => {
  it("creates, filters, updates and deletes without sharing another store's rows", async () => {
    const a = createMemoryStore();
    const b = createMemoryStore();
    const patient = await a.entities.Patient.create({ id: "hacked", deidentified_id: "RL-1", constructor: "no" });
    assert.notEqual(patient.id, "hacked");
    assert.equal(Object.hasOwn(patient, "constructor"), false);
    assert.equal(patient.deidentified_id, "RL-1");
    assert.equal((await b.entities.Patient.list()).length, 0);

    await a.entities.ImagingStudy.create({ patient_id: patient.id, study_date: "2026-01-02", modality: "X-ray" });
    await a.entities.ImagingStudy.create({ patient_id: "other", study_date: "2026-03-01", modality: "CT" });
    const mine = await a.entities.ImagingStudy.filter({ patient_id: patient.id }, "-study_date");
    assert.equal(mine.length, 1);
    assert.equal(mine[0].modality, "X-ray");

    const updated = await a.entities.Patient.update(patient.id, { status: "archived", id: "nope" });
    assert.equal(updated.status, "archived");
    assert.equal(updated.id, patient.id);

    await a.entities.Lesion.create({ study_id: "s1", label: "keep-me-not" });
    await a.entities.Lesion.create({ study_id: "s2", label: "stay" });
    await a.entities.Lesion.deleteMany({ study_id: "s1" });
    const lesions = await a.entities.Lesion.list();
    assert.deepEqual(lesions.map((row) => row.label), ["stay"]);
  });

  it("round-trips a stored image and rejects a missing id", async () => {
    const store = createMemoryStore();
    const saved = await store.saveFile({ bytes: jpeg, name: "chest.jpg", type: "image/jpeg" });
    const signed = await store.integrations.Core.CreateFileSignedUrl({ file_uri: saved.file_uri });
    assert.match(signed.signed_url, /^\/api\/files\/[0-9a-f-]{36}$/i);
    const file = await store.readFile(saved.file_uri);
    assert.equal(file.type, "image/jpeg");
    assert.equal(file.bytes[0], 0xff);
    await assert.rejects(() => store.entities.Patient.get("missing"), /missing Patient/);
  });
});

describe("disk store", () => {
  it("reloads records and files from a fresh directory", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "radlens-"));
    try {
      const store = await openStore(dir);
      const patient = await store.entities.Patient.create({ deidentified_id: "DISK-1" });
      const uploaded = await store.integrations.Core.UploadPrivateFile({
        file: new File([jpeg], "scan.jpg", { type: "image/jpeg" }),
      });
      const reopened = await openStore(dir);
      const loaded = await reopened.entities.Patient.get(patient.id);
      assert.equal(loaded.deidentified_id, "DISK-1");
      const file = await reopened.readFile(uploaded.file_uri);
      assert.equal(Buffer.compare(file.bytes, jpeg), 0);

      const other = await openStore(await fs.mkdtemp(path.join(os.tmpdir(), "radlens-empty-")));
      assert.equal((await other.entities.Patient.list()).length, 0);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});

describe("public record API", () => {
  it("rejects an unknown record type and an oversized body", async () => {
    const store = createMemoryStore();
    await assert.rejects(() => runRecordQuery(store, { entity: "User", op: "list" }), /Unknown record type/);
    await assert.rejects(
      () => runRecordQuery(store, { entity: "Patient", op: "create", data: { deidentified_id: "x".repeat(200_000) } }),
      /too large/,
    );
  });

  it("stores a JPEG and refuses a text file", async () => {
    const store = createMemoryStore();
    const saved = await storeUpload(store, new File([jpeg], "a.jpg", { type: "text/plain" }));
    assert.match(saved.file_uri, /^local:/);
    const stored = await store.readFile(saved.file_uri);
    assert.equal(stored.type, "image/jpeg");
    await assert.rejects(
      () => storeUpload(store, new File(["hello"], "notes.txt", { type: "text/plain" })),
      /Unsupported file type/,
    );
    assert.equal(rejectUpload(Buffer.alloc(0), "a.jpg"), "The file was empty. Nothing was stored.");
  });
});
