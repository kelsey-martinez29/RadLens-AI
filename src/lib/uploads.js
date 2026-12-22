// What a visitor is allowed to store. Checked from the bytes, not the
// browser-supplied MIME type.

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export function safeFileName(name) {
  const base = String(name || "upload").split(/[/\\]/).pop().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  return base || "upload";
}

export function sniffUpload(bytes, name) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array();
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return "image/png";
  if (data.length > 132 && String.fromCharCode(data[128], data[129], data[130], data[131]) === "DICM") {
    return "application/dicom";
  }
  const ext = String(name || "").toLowerCase().split(".").pop();
  if ((ext === "dcm" || ext === "dicom") && data.length > 0) return "application/dicom";
  return null;
}

export function rejectUpload(bytes, name) {
  if (!bytes || bytes.length === 0) return "The file was empty. Nothing was stored.";
  if (bytes.length > MAX_UPLOAD_BYTES) return "That file is larger than 15 MB. Nothing was stored.";
  if (!sniffUpload(bytes, name)) return "Unsupported file type — choose a JPG, PNG or DICOM file. Nothing was stored.";
  return null;
}
