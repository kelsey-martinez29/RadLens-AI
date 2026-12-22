import { isEntityName } from "@/lib/records-shared";
import { rejectUpload, safeFileName, sniffUpload } from "@/lib/uploads";

const MAX_RECORD_CHARS = 100_000;
const PUBLIC_LIST_CAP = 500;

function assertRecordSize(data) {
  let encoded = "";
  try {
    encoded = JSON.stringify(data ?? {});
  } catch {
    throw new Error("That record could not be stored.");
  }
  if (encoded.length > MAX_RECORD_CHARS) throw new Error("That record is too large to store.");
}

export async function runRecordQuery(store, data) {
  if (!isEntityName(data?.entity)) throw new Error("Unknown record type.");
  const api = store.entities[data.entity];
  if (data.op === "list") return api.list(data.sort, data.limit ?? PUBLIC_LIST_CAP);
  if (data.op === "filter") {
    const query = data.query || {};
    if (Object.keys(query).length > 12) throw new Error("Too many filters.");
    return api.filter(query, data.sort, data.limit ?? PUBLIC_LIST_CAP);
  }
  if (data.op === "get") {
    if (!data.id) throw new Error("Missing id.");
    return api.get(data.id);
  }
  if (data.op === "create") {
    assertRecordSize(data.data);
    return api.create(data.data || {});
  }
  if (data.op === "update") {
    if (!data.id) throw new Error("Missing id.");
    assertRecordSize(data.data);
    return api.update(data.id, data.data || {});
  }
  if (data.op === "delete") {
    if (!data.id) throw new Error("Missing id.");
    return api.delete(data.id);
  }
  throw new Error("Unsupported operation.");
}

export async function storeUpload(store, file) {
  if (!file || typeof file.arrayBuffer !== "function") throw new Error("Choose an image file to upload.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const reason = rejectUpload(bytes, file.name);
  if (reason) throw new Error(reason);
  const type = sniffUpload(bytes, file.name);
  return store.saveFile({ bytes, name: safeFileName(file.name), type });
}
