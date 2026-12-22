// Whether a study's stored file can be shown directly as an image. DICOM
// series still need a DICOMweb viewer; a stored raster does not.
const RASTER_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];

export function hasStoredRaster(study) {
  if (!study?.file_uri) return false;
  const name = String(study.file_name || study.file_uri).toLowerCase().split("?")[0];
  const extension = name.split(".").pop();
  return RASTER_EXTENSIONS.includes(extension);
}