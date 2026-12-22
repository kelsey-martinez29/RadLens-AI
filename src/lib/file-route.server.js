import { fileIdFromUri, fileUriFor } from "@/lib/records-shared";
import { getStore } from "@/lib/store.server";
import { resolveContentType } from "@/lib/uploads";

function storedFileResponse(file) {
  if (!file?.bytes?.length) return new Response("Not found", { status: 404 });
  return new Response(file.bytes, {
    headers: {
      "content-type": resolveContentType(file.bytes, file.type),
      "content-length": String(file.bytes.length),
      "cache-control": "private, max-age=300",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
    },
  });
}

// `store` lets a test serve a fixture without the process-wide data directory.
// The HTTP route calls this with the id only.
export async function serveStoredFile(id, store) {
  if (!fileIdFromUri(fileUriFor(id))) return new Response("Not found", { status: 404 });
  const source = store || await getStore();
  const file = await source.readFile(fileUriFor(id));
  return storedFileResponse(file);
}
