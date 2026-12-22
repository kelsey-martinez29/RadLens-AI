import { fileIdFromUri, fileUriFor } from "@/lib/records-shared";
import { getStore } from "@/lib/store.server";

const TYPES = new Set(["image/jpeg", "image/png", "application/dicom"]);

export async function serveStoredFile(id) {
  if (!fileIdFromUri(fileUriFor(id))) return new Response("Not found", { status: 404 });
  const store = await getStore();
  const file = await store.readFile(fileUriFor(id));
  if (!file?.bytes?.length) return new Response("Not found", { status: 404 });
  const type = TYPES.has(file.type) ? file.type : "application/octet-stream";
  return new Response(file.bytes, {
    headers: {
      "content-type": type,
      "content-length": String(file.bytes.length),
      "cache-control": "private, max-age=300",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
    },
  });
}
