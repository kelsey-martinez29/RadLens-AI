// Shared by the browser client and the server store. No Node built-ins.

export const ENTITY_NAMES = [
  "Patient",
  "ImagingStudy",
  "AnalysisRun",
  "Lesion",
  "Report",
  "Comparison",
  "Notification",
  "PneumoniaLocalization",
];

const FILE_URI_PREFIX = "local:";

export function fileUriFor(id) {
  return `${FILE_URI_PREFIX}${id}`;
}

export function fileIdFromUri(fileUri) {
  const value = String(fileUri || "");
  if (!value.startsWith(FILE_URI_PREFIX)) return null;
  const id = value.slice(FILE_URI_PREFIX.length);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

export function isEntityName(name) {
  return ENTITY_NAMES.includes(name);
}
