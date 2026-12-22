import { modelByKey } from "@/lib/modalities";
import { modelConfig } from "@/lib/inference.server";
import { hasStoredRaster } from "@/lib/study-image";

// ─────────────────────────────────────────────────────────────────────────────
// Pneumonia localization — server only.
// A separate research endpoint (/localize) on the same configured chest X-ray
// service. It returns an opacity mask, never a measurement, and it is stored
// apart from the DenseNet classification output.
// ─────────────────────────────────────────────────────────────────────────────

// Fixed by the service: it answers 422 unless both values are exactly these.
const LOCALIZE_TASK = "pneumonia_opacity_segmentation";
const LOCALIZE_MODALITY = "X-ray";

const nowIso = () => new Date().toISOString();

const num = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const pair = (value) => {
  const list = Array.isArray(value) ? value.map((entry) => num(entry)) : [];
  return list.length === 2 && list.every((entry) => entry !== null) ? list : [null, null];
};

const detailText = (data, raw) => {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (detail) return JSON.stringify(detail).slice(0, 200);
  return raw ? raw.slice(0, 180) : "";
};

async function save(store, study, fields) {
  return store.entities.PneumoniaLocalization.create({
    study_id: study.id,
    patient_id: study.patient_id,
    deidentified_id: study.deidentified_id || null,
    task: LOCALIZE_TASK,
    requested_at: nowIso(),
    ...fields,
  });
}

async function fail(store, study, status, error, extra = {}) {
  const record = await save(store, study, { status, error, ...extra });
  return { ok: false, status, error, localization: record };
}

export async function runPneumoniaLocalization(store, studyId) {
  let study;
  try {
    study = await store.entities.ImagingStudy.get(studyId);
  } catch {
    return { ok: false, status: "not_found", error: "This study could not be loaded." };
  }

  if (String(study.modality || "").trim().toLowerCase() !== "x-ray") {
    return fail(
      store,
      study,
      "unsupported",
      `Pneumonia localization is only available for chest X-ray studies. This study is ${study.modality || "an unknown modality"}.`,
    );
  }

  if (!hasStoredRaster(study)) {
    return fail(
      store,
      study,
      "unsupported",
      "This study has no stored JPG/PNG image to localize. Localization needs the image file itself, not a DICOM series reference.",
    );
  }

  const model = modelByKey("chest_xray");
  const config = modelConfig(model);
  if (!config?.endpoint) {
    return fail(
      store,
      study,
      "not_configured",
      `Chest X-ray inference is not configured — set ${config?.secret_prefix || "RADLENS_XRAY"}_URL so the app can reach /localize.`,
    );
  }

  let signed;
  try {
    signed = await store.integrations.Core.CreateFileSignedUrl({
      file_uri: study.file_uri,
      expires_in: 900,
    });
    if (!signed?.signed_url || !/^https?:\/\//i.test(signed.signed_url)) {
      throw new Error("RADLENS_PUBLIC_URL is not an http(s) origin the inference service can fetch.");
    }
  } catch (error) {
    return fail(
      store,
      study,
      "failed",
      `Could not create a readable image URL for the service (${error?.message || "signing failed"}).`,
    );
  }

  const payload = {
    task: LOCALIZE_TASK,
    modality: LOCALIZE_MODALITY,
    body_part: study.body_part || null,
    study: {
      id: study.id,
      study_uid: study.study_uid || study.id,
      study_date: study.study_date,
      slice_count: study.slice_count ?? null,
      series_count: study.series_count ?? null,
      technique: study.technique || null,
    },
    images: [
      {
        url: signed.signed_url,
        file_name: study.file_name || null,
        encoding: "raster",
        expires_in: 900,
      },
    ],
    dicomweb: null,
  };

  let response;
  let raw = "";
  try {
    response = await fetch(`${config.endpoint}/localize`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(config.auth_key ? { authorization: `Bearer ${config.auth_key}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(120000),
    });
    raw = await response.text();
  } catch (error) {
    const timedOut = error?.name === "TimeoutError";
    return fail(
      store,
      study,
      "failed",
      timedOut
        ? "The localization service did not answer within 120 seconds."
        : `Could not reach the localization service at ${config.endpoint_host || "the configured endpoint"}: ${error?.message || "network error"}.`,
    );
  }

  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return fail(
        store,
        study,
        "failed",
        config.auth_key
          ? `The localization service rejected the API key (${response.status}). Check that ${config.secret_prefix}_KEY holds the exact key the service was deployed with — a trailing space is enough to fail.`
          : `The localization service answered ${response.status} and appears to require an API key, but ${config.secret_prefix}_KEY is not set.`,
      );
    }
    const detail = detailText(data, raw);
    return fail(
      store,
      study,
      "failed",
      `Localization service returned ${response.status}${detail ? `: ${detail}` : ""}.`,
    );
  }

  if (!data || typeof data !== "object") {
    return fail(store, study, "failed", "The localization service returned an empty body.");
  }

  const reported = data.model || {};
  if (reported.task && reported.task !== LOCALIZE_TASK) {
    return fail(
      store,
      study,
      "failed",
      `The service answered task "${reported.task}" but pneumonia localization was requested. Result rejected.`,
    );
  }

  const segmentation = data.segmentation || {};
  const mask = typeof segmentation.mask_png_base64 === "string" ? segmentation.mask_png_base64.trim() : "";
  if (!mask) {
    return fail(store, study, "failed", "The localization service returned no segmentation mask.");
  }
  if (!mask.startsWith("iVBOR")) {
    return fail(store, study, "failed", "The returned mask was not a PNG image, so it was not stored.");
  }

  const meta = {
    model_name: reported.name || null,
    model_version: reported.version || null,
    model_modality: reported.modality || null,
    classification_score: num(data.classification_score),
    threshold: num(segmentation.threshold),
    highlighted_fraction: num(segmentation.highlighted_fraction),
    mask_label: segmentation.label || null,
    mask_units: segmentation.units || null,
    limitations: typeof data.limitations === "string" ? data.limitations : null,
  };

  const [maskWidth, maskHeight] = pair(segmentation.mask_size);
  const [sourceWidth, sourceHeight] = pair(segmentation.original_image_size);

  let fileUri;
  try {
    const bytes = Uint8Array.from(atob(mask), (character) => character.charCodeAt(0));
    const uploaded = await store.integrations.Core.UploadPrivateFile({
      file: new File([new Blob([bytes], { type: "image/png" })], `pneumonia-mask-${study.id}.png`, {
        type: "image/png",
      }),
    });
    fileUri = uploaded?.file_uri;
  } catch (error) {
    return fail(
      store,
      study,
      "failed",
      `The mask was returned but could not be stored privately (${error?.message || "upload failed"}).`,
      meta,
    );
  }
  if (!fileUri) {
    return fail(store, study, "failed", "The mask was returned but storage did not confirm a file location.", meta);
  }

  const localization = await save(store, study, {
    status: "completed",
    ...meta,
    mask_file_uri: fileUri,
    mask_width: maskWidth,
    mask_height: maskHeight,
    source_image_width: sourceWidth,
    source_image_height: sourceHeight,
    completed_at: nowIso(),
  });

  return { ok: true, status: "completed", localization };
}