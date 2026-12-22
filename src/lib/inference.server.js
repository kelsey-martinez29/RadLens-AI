import { secretGet } from "@/lib/env.server";
import { MODALITY_MODELS } from "@/lib/modalities";

// ─────────────────────────────────────────────────────────────────────────────
// Inference router — server only.
// Every endpoint and key is read from workspace secrets; nothing here is ever
// shipped to the browser, and no model is assumed to exist until its URL is set.
// ─────────────────────────────────────────────────────────────────────────────

function hostOf(url) {
  if (!url) return null;
  try {
    return new URL(url).host || null;
  } catch {
    return null;
  }
}

function firstSecret(names) {
  for (const name of names) {
    if (!name) continue;
    const value = secretGet(name);
    if (value) return value;
  }
  return null;
}

// Deployments created before the rename still store ONCOLENS_*. A RADLENS_*
// value wins; the old name is read only when the new one is empty.
function legacySecretName(name) {
  if (!name || !name.startsWith("RADLENS_")) return null;
  return `ONCOLENS_${name.slice("RADLENS_".length)}`;
}

function secretValue(name) {
  return firstSecret([name, legacySecretName(name)]);
}

const finite = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

// Per-modality configuration: RADLENS_XRAY_* / RADLENS_CT_* / RADLENS_MRI_*.
// Each name falls back to the previous ONCOLENS_* secret when unset.
// A legacy single-endpoint install (RADLENS_INFERENCE_* / ONCOLENS_INFERENCE_*)
// routes chest CT only, because that is the only task it was ever pointed at.
export function modelConfig(model) {
  if (!model || !model.secret_prefix) return null;
  const prefix = model.secret_prefix;
  const legacy = model.fallback_secret_prefix;
  const primaryUrl = secretValue(`${prefix}_URL`);

  const url = firstSecret([
    `${prefix}_URL`,
    legacySecretName(`${prefix}_URL`),
    legacy ? `${legacy}_URL` : null,
    legacy ? legacySecretName(`${legacy}_URL`) : null,
  ]);
  const key = firstSecret([
    `${prefix}_KEY`,
    legacySecretName(`${prefix}_KEY`),
    legacy ? `${legacy}_KEY` : null,
    legacy ? legacySecretName(`${legacy}_KEY`) : null,
  ]);
  const name = firstSecret([
    `${prefix}_MODEL`,
    legacySecretName(`${prefix}_MODEL`),
    legacy ? `${legacy}_MODEL_NAME` : null,
    legacy ? legacySecretName(`${legacy}_MODEL_NAME`) : null,
  ]);

  return {
    model_key: model.key,
    task: model.task,
    enabled: model.enabled,
    endpoint: url ? url.replace(/\/+$/, "") : null,
    endpoint_host: hostOf(url),
    auth_key: key,
    key_present: Boolean(key),
    model_name: name,
    configured: Boolean(url && model.task),
    secret_prefix: prefix,
    using_legacy_endpoint: Boolean(url && legacy && !primaryUrl),
  };
}

export function getInferenceState() {
  const models = MODALITY_MODELS.map((model) => {
    const config = modelConfig(model);
    return {
      key: model.key,
      label: model.label,
      task: model.task,
      task_label: model.task_label,
      output: model.output,
      priority: model.priority,
      enabled: model.enabled,
      configured: Boolean(config?.configured),
      endpoint_host: config?.endpoint_host || null,
      key_present: Boolean(config?.key_present),
      model_name: config?.model_name || null,
      secret_prefix: model.secret_prefix,
      using_legacy_endpoint: Boolean(config?.using_legacy_endpoint),
    };
  });

  const live = models.filter((m) => m.configured);
  return {
    configured: live.length > 0,
    endpoint_host: live[0]?.endpoint_host || null,
    model_name: live[0]?.model_name || null,
    models,
    dicomweb_host: hostOf(secretValue("RADLENS_DICOMWEB_URL")),
    ohif_host: hostOf(secretValue("RADLENS_OHIF_URL")),
  };
}

function encodingOf(fileName) {
  const ext = String(fileName || "").toLowerCase().split(".").pop();
  if (["dcm", "dicom"].includes(ext)) return "dicom";
  if (["zip"].includes(ext)) return "series_zip";
  if (["nii", "gz"].includes(ext)) return "nifti";
  if (["png", "jpg", "jpeg", "webp", "tif", "tiff", "bmp"].includes(ext)) return "raster";
  return "unknown";
}

// The inference service fetches the image itself, so the URL has to be an
// absolute origin (RADLENS_PUBLIC_URL) rather than a browser-relative path.
async function signedImage(store, study) {
  if (!study.file_uri) return null;
  try {
    const { signed_url } = await store.integrations.Core.CreateFileSignedUrl({
      file_uri: study.file_uri,
      expires_in: 900,
    });
    if (!signed_url || !/^https?:\/\//i.test(signed_url)) {
      throw new Error("RADLENS_PUBLIC_URL is not an http(s) origin the inference service can fetch.");
    }
    return {
      url: signed_url,
      file_name: study.file_name || null,
      encoding: encodingOf(study.file_name),
      expires_in: 900,
    };
  } catch (error) {
    throw new Error(
      `Could not create a readable image URL for the model (${error?.message || "signing failed"}).`,
    );
  }
}

export async function inferStudy(store, model, config, study) {
  const image = await signedImage(store, study);
  if (!image) {
    throw new Error("This study has no stored image file to send to the model.");
  }

  const payload = {
    task: model.task,
    modality: study.modality,
    body_part: study.body_part || null,
    study: {
      id: study.id,
      study_uid: study.study_uid || study.id,
      study_date: study.study_date,
      slice_count: study.slice_count ?? null,
      series_count: study.series_count ?? null,
      technique: study.technique || null,
    },
    images: [image],
    dicomweb: secretValue("RADLENS_DICOMWEB_URL")
      ? { base_url: secretValue("RADLENS_DICOMWEB_URL"), study_uid: study.study_uid || null }
      : null,
    requested_output: model.output,
  };

  const res = await fetch(`${config.endpoint}/infer`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(config.auth_key ? { authorization: `Bearer ${config.auth_key}` } : {}),
      "x-radlens-task": model.task,
      "x-radlens-modality": model.key,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120000),
  });

  const text = await res.text();
  if (!res.ok) {
    // A rejected key is the most common setup mistake, so it names the secret to fix.
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        config.auth_key
          ? `The ${model.label} service rejected the API key (${res.status}). Check that ${config.secret_prefix}_KEY holds the exact key the service was deployed with — a trailing space or a copied prefix is enough to fail.`
          : `The ${model.label} service answered ${res.status} and appears to require an API key, but ${config.secret_prefix}_KEY is not set. Requests are sent without one unless you add it.`,
      );
    }
    throw new Error(`Inference service returned ${res.status}${text ? `: ${text.slice(0, 180)}` : ""}`);
  }

  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("Inference service did not return JSON.");
  }
  return normalizeResult(model, config, data);
}

// Accepts only output that matches the task that was routed, so a CT model can
// never answer an X-ray request with lung-nodule measurements.
export function normalizeResult(model, config, data) {
  if (!data || typeof data !== "object") {
    throw new Error("Inference service returned an empty body.");
  }

  const reported = data.model || {};
  const reportedTask = reported.task || data.task || null;
  if (reportedTask && reportedTask !== model.task) {
    throw new Error(
      `Model answered task "${reportedTask}" but this study was routed as "${model.task}". Result rejected.`,
    );
  }

  const reportedModality = reported.modality || data.modality || null;
  if (reportedModality && model.body_parts.length) {
    const known = MODALITY_MODELS.find((m) =>
      m.study_modalities.includes(String(reportedModality).trim().toUpperCase()),
    );
    if (known && known.key !== model.key) {
      throw new Error(
        `Model reports modality "${reportedModality}" but this study was routed to the ${model.label} model. Result rejected.`,
      );
    }
  }

  const uncertaintyRaw = data.uncertainty;
  const studyUncertainty =
    typeof uncertaintyRaw === "number" ? uncertaintyRaw : finite(uncertaintyRaw?.value);

  const base = {
    model_name: reported.name || config.model_name || "Unnamed external model",
    model_version: reported.version || "unreported",
    model_task: reportedTask || model.task,
    model_modality: reportedModality || model.canonical_modality,
    uncertainty: studyUncertainty,
  };

  if (model.output === "findings") {
    const raw = Array.isArray(data.findings) ? data.findings : null;
    if (!raw) {
      throw new Error(`Service did not return a findings array for ${model.task}.`);
    }
    const findings = raw.map((entry, index) => {
      const probability = finite(entry.probability ?? entry.score);
      const uncertainty = finite(entry.uncertainty) ?? (probability === null ? null : Number((1 - probability).toFixed(3)));
      return {
        label: entry.label || entry.name || `Finding ${index + 1}`,
        location: entry.location || null,
        probability,
        uncertainty,
        threshold: finite(entry.threshold),
        uncertain: Boolean(entry.uncertain) || (uncertainty !== null && uncertainty > 0.5),
      };
    });
    return { ...base, findings, lesions: [] };
  }

  const rawLesions = Array.isArray(data.lesions) ? data.lesions : null;
  if (!rawLesions) {
    throw new Error(`Service did not return a lesions array for ${model.task}.`);
  }
  const lesions = rawLesions
    .filter((entry) => finite(entry.diameter_mm) !== null)
    .map((entry, index) => {
      const confidence = finite(entry.confidence);
      const uncertainty = finite(entry.uncertainty) ?? (confidence === null ? null : Number((1 - confidence).toFixed(3)));
      return {
        label: entry.label || `Lesion ${index + 1}`,
        location: entry.location || "Unspecified segment",
        diameter_mm: finite(entry.diameter_mm),
        volume_mm3: finite(entry.volume_mm3),
        confidence,
        uncertainty,
        slice_index: finite(entry.slice_index),
        pos_x: finite(entry.pos_x),
        pos_y: finite(entry.pos_y),
        pos_r: finite(entry.pos_r),
      };
    });

  return { ...base, findings: [], lesions };
}