import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serveStoredFile } from "@/lib/file-route.server.js";
import { createMemoryStore } from "@/lib/record-store.js";
import { fileIdFromUri } from "@/lib/records-shared.js";
import { storeUpload } from "@/lib/records-api.server.js";
import { rejectUpload, resolveContentType, sniffImageBytes, sniffUpload } from "@/lib/uploads.js";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const gif89 = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const gif87 = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]);
const webp = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const html = Uint8Array.from(Buffer.from("<html><script>alert(1)</script></html>"));

function dicomBytes() {
  const data = Buffer.alloc(140);
  data.write("DICM", 128, "ascii");
  return data;
}

let seq = 0;
function fileId() {
  seq += 1;
  return `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
}

function legacyStore(type, bytes, name = "scan.bin") {
  const id = fileId();
  const store = createMemoryStore({
    files: { [id]: { name, type, size: bytes.length, bytes } },
  });
  return { id, store };
}

async function servedType(type, bytes, name) {
  const { id, store } = legacyStore(type, bytes, name);
  const response = await serveStoredFile(id, store);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("content-disposition"), "inline");
  assert.equal(response.headers.get("content-length"), String(bytes.length));
  assert.equal(Buffer.compare(Buffer.from(await response.arrayBuffer()), Buffer.from(bytes)), 0);
  return response.headers.get("content-type");
}

describe("image byte signatures", () => {
  it("names JPEG, PNG, GIF and WebP from the header bytes", () => {
    assert.equal(sniffImageBytes(jpeg), "image/jpeg");
    assert.equal(sniffImageBytes(png), "image/png");
    assert.equal(sniffImageBytes(gif89), "image/gif");
    assert.equal(sniffImageBytes(gif87), "image/gif");
    assert.equal(sniffImageBytes(webp), "image/webp");
    assert.equal(sniffImageBytes(html), null);
    assert.equal(sniffImageBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])), null);
  });

  it("keeps visitor uploads to JPEG, PNG and DICOM", () => {
    assert.equal(sniffUpload(jpeg, "note.txt"), "image/jpeg");
    assert.equal(sniffUpload(png, "note.txt"), "image/png");
    assert.equal(sniffUpload(gif89, "anim.gif"), null);
    assert.equal(sniffUpload(webp, "pic.webp"), null);
    assert.equal(sniffUpload(html, "page.html"), null);
    assert.equal(sniffUpload(dicomBytes(), "slice.bin"), "application/dicom");
    assert.equal(rejectUpload(gif89, "anim.gif"), "Unsupported file type — choose a JPG, PNG or DICOM file. Nothing was stored.");
    assert.equal(rejectUpload(webp, "pic.webp"), "Unsupported file type — choose a JPG, PNG or DICOM file. Nothing was stored.");
  });

  it("prefers a real image type over a generic octet-stream label", () => {
    assert.equal(resolveContentType(jpeg, "application/octet-stream"), "image/jpeg");
    assert.equal(resolveContentType(jpeg, "binary/octet-stream"), "image/jpeg");
    assert.equal(resolveContentType(jpeg, "Application/Octet-Stream; charset=binary"), "image/jpeg");
    assert.equal(resolveContentType(png, "binary/octet-stream"), "image/png");
    assert.equal(resolveContentType(gif89, "application/octet-stream"), "image/gif");
    assert.equal(resolveContentType(webp, "binary/octet-stream"), "image/webp");
    assert.equal(resolveContentType(png, "image/jpeg"), "image/png");
    assert.equal(resolveContentType(dicomBytes(), "application/octet-stream"), "application/dicom");
    assert.equal(resolveContentType(html, "text/html"), "application/octet-stream");
    assert.equal(resolveContentType(html, "image/svg+xml"), "application/octet-stream");
    assert.equal(resolveContentType(html, "application/octet-stream"), "application/octet-stream");
    assert.equal(resolveContentType(html, "application/dicom"), "application/dicom");
  });
});

describe("stored file response", () => {
  it("serves a legacy octet-stream image as its real image type", async () => {
    assert.equal(await servedType("application/octet-stream", jpeg, "nih-cxr14-1-0.jpg"), "image/jpeg");
    assert.equal(await servedType("binary/octet-stream", png, "chest.png"), "image/png");
    assert.equal(await servedType("application/octet-stream", gif89, "clip.gif"), "image/gif");
    assert.equal(await servedType("binary/octet-stream", webp, "clip.webp"), "image/webp");
    assert.equal(await servedType("application/octet-stream", dicomBytes(), "slice.dcm"), "application/dicom");
  });

  it("keeps an already-correct image type and does not promote other bytes", async () => {
    assert.equal(await servedType("image/png", png, "chest.png"), "image/png");
    assert.equal(await servedType("image/jpeg", jpeg, "chest.jpg"), "image/jpeg");
    assert.equal(await servedType("application/dicom", dicomBytes(), "slice.dcm"), "application/dicom");
    assert.equal(await servedType("text/html", html, "notes.html"), "application/octet-stream");
    assert.equal(await servedType("image/svg+xml", html, "icon.svg"), "application/octet-stream");
    assert.equal(
      await servedType("application/dicom", Buffer.from("not-image-bytes"), "legacy.dcm"),
      "application/dicom",
    );
  });

  it("rewrites a generic type when the file is saved", async () => {
    const store = createMemoryStore();
    const saved = await store.saveFile({ bytes: jpeg, name: "nih.jpg", type: "binary/octet-stream" });
    const stored = await store.readFile(saved.file_uri);
    assert.equal(stored.type, "image/jpeg");
    const response = await serveStoredFile(fileIdFromUri(saved.file_uri), store);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");

    const uploaded = await store.integrations.Core.UploadPrivateFile({
      file: new File([png], "mask.png", { type: "application/octet-stream" }),
    });
    assert.equal((await store.readFile(uploaded.file_uri)).type, "image/png");
  });

  it("still refuses a non-image upload", async () => {
    const store = createMemoryStore();
    await assert.rejects(
      () => storeUpload(store, new File([html], "notes.html", { type: "text/html" })),
      /Unsupported file type/,
    );
    await assert.rejects(
      () => storeUpload(store, new File([gif89], "anim.gif", { type: "image/gif" })),
      /Unsupported file type/,
    );
  });

  it("answers 404 for a bad id or a missing file", async () => {
    const store = createMemoryStore();
    const missing = await serveStoredFile("00000000-0000-4000-8000-000000000099", store);
    assert.equal(missing.status, 404);
    const bad = await serveStoredFile("../etc/passwd", store);
    assert.equal(bad.status, 404);
    const empty = await serveStoredFile("not-a-uuid");
    assert.equal(empty.status, 404);
  });
});
