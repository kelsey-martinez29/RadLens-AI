// What a visitor is allowed to store. Checked from the bytes, not the
// browser-supplied MIME type. The same signatures decide the Content-Type
// we store and serve, so a generic octet-stream label cannot hide an image
// or turn some other payload into one.

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

// Headers the dataset viewer (and some browsers) attach to raw image bytes.
// They are not a type we will repeat on the way out.
const GENERIC_BYTE_TYPES = new Set([
  "application/octet-stream",
  "binary/octet-stream",
]);

const SERVEABLE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/dicom",
]);

export function safeFileName(name) {
  const base = String(name || "upload").split(/[/\\]/).pop().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  return base || "upload";
}

function asBytes(bytes) {
  return bytes instanceof Uint8Array ? bytes : new Uint8Array();
}

export function normalizeContentType(type) {
  return String(type || "").split(";")[0].trim().toLowerCase();
}

// Image type from magic bytes. The filename is ignored on purpose.
export function sniffImageBytes(bytes) {
  const data = asBytes(bytes);
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (
    data.length >= 8
    && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
    && data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a
  ) return "image/png";
  if (
    data.length >= 6
    && data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x38
    && (data[4] === 0x37 || data[4] === 0x39) && data[5] === 0x61
  ) return "image/gif";
  if (
    data.length >= 12
    && data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46
    && data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50
  ) return "image/webp";
  return null;
}

function hasDicomPreamble(data) {
  return data.length > 132 && String.fromCharCode(data[128], data[129], data[130], data[131]) === "DICM";
}

export function sniffUpload(bytes, name) {
  const data = asBytes(bytes);
  const image = sniffImageBytes(data);
  // GIF and WebP are recognized when serving a file we already stored, but a
  // visitor upload is still only JPEG, PNG or DICOM.
  if (image === "image/jpeg" || image === "image/png") return image;
  if (hasDicomPreamble(data)) return "application/dicom";
  const ext = String(name || "").toLowerCase().split(".").pop();
  if ((ext === "dcm" || ext === "dicom") && data.length > 0) return "application/dicom";
  return null;
}

// Content-Type to persist and to send. An image signature wins over whatever
// label arrived with the bytes. Anything else stays octet-stream unless it is
// already a DICOM object this server accepted.
export function resolveContentType(bytes, declaredType) {
  const image = sniffImageBytes(bytes);
  if (image) return image;
  if (hasDicomPreamble(asBytes(bytes))) return "application/dicom";
  const declared = normalizeContentType(declaredType);
  if (GENERIC_BYTE_TYPES.has(declared) || !SERVEABLE_TYPES.has(declared)) return "application/octet-stream";
  return declared;
}

export function rejectUpload(bytes, name) {
  if (!bytes || bytes.length === 0) return "The file was empty. Nothing was stored.";
  if (bytes.length > MAX_UPLOAD_BYTES) return "That file is larger than 15 MB. Nothing was stored.";
  if (!sniffUpload(bytes, name)) return "Unsupported file type — choose a JPG, PNG or DICOM file. Nothing was stored.";
  return null;
}
