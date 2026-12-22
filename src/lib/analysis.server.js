import { resolveStudyModality } from "@/lib/modalities";
import { modelConfig, inferStudy } from "@/lib/inference.server";
import { datasetLabelText, examDateLabel, isDatasetSample } from "@/lib/nih-dataset";

export const STAGES = [
  { key: "received", label: "Scan received" },
  { key: "validated", label: "Image & metadata validated" },
  { key: "modality", label: "Modality routed to model" },
  { key: "inference", label: "AI model running" },
  { key: "segmentation", label: "Segmentation completed" },
  { key: "measurements", label: "Measurements calculated" },
  { key: "comparison", label: "Previous scans compared" },
  { key: "report", label: "Preliminary report generated" },
  { key: "review", label: "Validation or review required" },
];

// A classification model returns probabilities, not geometry — its stages say so.
const CLASSIFICATION_STAGES = STAGES.map((stage) => {
  if (stage.key === "segmentation") return { ...stage, label: "Class probabilities computed" };
  if (stage.key === "measurements") return { ...stage, label: "Confidence recorded" };
  return stage;
});

const now = () => new Date().toISOString();

function initialStages(model) {
  const base = model?.output === "findings" ? CLASSIFICATION_STAGES : STAGES;
  return base.map((stage) => ({ ...stage, status: "pending", detail: "", at: "" }));
}

function setStage(stages, key, status, detail) {
  return stages.map((stage) =>
    stage.key === key
      ? { ...stage, status, detail: detail || stage.detail, at: status === "pending" ? "" : now() }
      : stage,
  );
}

function volumeFromDiameter(mm) {
  return (4 / 3) * Math.PI * Math.pow(mm / 2, 3);
}

async function buildComparison(store, study, lesions) {
  const all = await store.entities.ImagingStudy.filter({ patient_id: study.patient_id });
  const prior = all
    .filter((s) => s.study_date < study.study_date && s.status !== "failed" && s.modality === study.modality)
    .sort((a, b) => (a.study_date < b.study_date ? 1 : -1))
    .find((s) => s.status === "analyzed");

  if (!prior || !lesions.length) return { comparison: null, prior };

  const priorLesions = await store.entities.Lesion.filter({ study_id: prior.id });
  if (!priorLesions.length) return { comparison: null, prior };

  const current = lesions[0];
  const sameLocation = priorLesions.find(
    (l) => (l.location || "").toLowerCase() === (current.location || "").toLowerCase(),
  );
  const matched =
    sameLocation ||
    priorLesions
      .slice()
      .sort((a, b) => Math.abs(a.diameter_mm - current.diameter_mm) - Math.abs(b.diameter_mm - current.diameter_mm))[0];
  const priorD = Number(matched.diameter_mm);
  const currentD = Number(current.diameter_mm);
  const deltaMm = currentD - priorD;
  const deltaPct = priorD > 0 ? (deltaMm / priorD) * 100 : null;
  const priorV = volumeFromDiameter(priorD);
  const currentV = volumeFromDiameter(currentD);

  const record = await store.entities.Comparison.create({
    patient_id: study.patient_id,
    prior_study_id: prior.id,
    current_study_id: study.id,
    prior_date: prior.study_date,
    current_date: study.study_date,
    lesion_label: current.label,
    prior_diameter_mm: priorD,
    current_diameter_mm: currentD,
    diameter_delta_mm: Number(deltaMm.toFixed(1)),
    diameter_delta_pct: deltaPct === null ? null : Number(deltaPct.toFixed(1)),
    volume_delta_pct: Number((((currentV - priorV) / priorV) * 100).toFixed(1)),
    uncertain: !sameLocation,
    match_basis: sameLocation
      ? `${matched.location} · matched by anatomical segment`
      : `${matched.location} → ${current.location} · matched by nearest size, location differs`,
    notes: "Automatic match between the two most recent analysed studies for this patient.",
  });

  return { comparison: record, prior };
}

function buildLesionReport({ model, lesions, comparison, mode, modelName, modelVersion }) {
  const source = mode === "reference_demo"
    ? "reference annotation shipped with the demonstration case"
    : `automated segmentation (${modelName} ${modelVersion})`;

  if (!lesions.length) {
    return {
      findings: [
        `No ${model.key === "chest_ct" ? "pulmonary nodule" : "measurable lesion"} above the model's detection threshold was identified — ${source}.`,
      ],
      comparisonText: "No measurable lesion to track; no interval comparison was produced.",
      impression: "No suspicious lesion detected by the automated model. No interval comparison is available.",
      limitations:
        mode === "reference_demo"
          ? "No reference annotation was bundled with this demonstration case, so no measurement was produced."
          : `Automated negative result from ${modelName} ${modelVersion} on a research prototype. A negative model output does not exclude disease; radiologist review is required.`,
    };
  }

  const lead = lesions[0];
  const findings = lesions.map((l) => {
    const uncertainty = Number.isFinite(Number(l.uncertainty))
      ? ` Model uncertainty ${Number(l.uncertainty).toFixed(2)}.`
      : "";
    return `${l.location} ${l.label}: longest axial diameter ${Number(l.diameter_mm).toFixed(1)} mm, estimated volume ${Math.round(Number(l.volume_mm3)).toLocaleString("en-US")} mm³ — ${source}.${uncertainty}`;
  });

  let comparisonText = "No earlier analysed study for this patient; no interval comparison is available.";
  let impression = `${lead.location} ${lead.label} measuring ${Number(lead.diameter_mm).toFixed(1)} mm. No prior study available for interval assessment.`;

  if (comparison) {
    const pct = comparison.diameter_delta_pct;
    const dir = pct === null ? "no reliable change" : pct > 0 ? "increase" : pct < 0 ? "decrease" : "no change";
    comparisonText =
      `Compared with the prior study of ${comparison.prior_date}, the ${comparison.lesion_label.toLowerCase()} measures ` +
      `${Number(comparison.current_diameter_mm).toFixed(1)} mm versus ${Number(comparison.prior_diameter_mm).toFixed(1)} mm ` +
      `(${pct === null ? "—" : `${pct > 0 ? "+" : ""}${Number(pct).toFixed(1)}%`} diameter, ` +
      `${comparison.volume_delta_pct > 0 ? "+" : ""}${Number(comparison.volume_delta_pct).toFixed(0)}% estimated volume).` +
      (comparison.uncertain ? " Lesion matching between studies is uncertain: the anatomical location differs." : "");
    impression =
      `${dir === "no change" ? "Stable" : `Interval ${dir} in`} the ${comparison.lesion_label.toLowerCase()}: ` +
      `${Number(comparison.prior_diameter_mm).toFixed(1)} mm → ${Number(comparison.current_diameter_mm).toFixed(1)} mm` +
      `${pct === null ? "" : ` (${pct > 0 ? "+" : ""}${Number(pct).toFixed(1)}%)`}.` +
      (comparison.uncertain ? " Match confidence between studies is low; review is recommended." : "");
  }

  const limitations =
    mode === "reference_demo"
      ? "Measurements come from a reference annotation set bundled with a synthetic demonstration case. No inference model processed this study's pixel data. Values are illustrative and must not be read as measurements of the patient's imaging."
      : `Automated measurements from ${modelName} ${modelVersion} (${model.task}) on a research prototype. The model is not clinically validated; all output requires radiologist review before any clinical use.`;

  return { findings, comparisonText, impression, limitations };
}

// Public NIH labels for a chest X-ray when no inference URL is configured.
// Probabilities stay null: the dataset publishes names, not scores.
export function nihReferenceFindings(study, model) {
  const labels = Array.isArray(study?.dataset_labels)
    ? study.dataset_labels.map((label) => String(label).trim()).filter(Boolean)
    : [];
  return {
    model_name: "NIH ChestX-ray14 reference labels",
    model_version: "dataset-annotation",
    model_task: model.task,
    model_modality: model.canonical_modality,
    uncertainty: null,
    findings: labels.map((label) => ({
      label,
      location: null,
      probability: null,
      uncertainty: null,
      threshold: null,
      uncertain: false,
    })),
    lesions: [],
  };
}

export function canUseNihReferenceDemo(study, model, config) {
  return Boolean(
    model?.output === "findings" &&
      model?.key === "chest_xray" &&
      !config?.configured &&
      isDatasetSample(study),
  );
}

function buildClassificationReport({ study, model, findings, mode, modelName, modelVersion }) {
  if (mode === "reference_demo") {
    const labels = findings.map((finding) => finding.label).filter(Boolean);
    const listed = labels.length ? labels.join(", ") : "none listed";
    const dataset = study.dataset_name || "NIH ChestX-ray14";
    return {
      findings: [
        `Public ${dataset} reference annotations for this scan: ${listed}. These are dataset labels, not model output. No probability was assigned.`,
      ],
      comparisonText:
        "No model scores were produced, so no numeric interval comparison is available. Dataset labels are not measurements and are not probabilities.",
      impression: labels.length
        ? `Dataset reference labels: ${listed}. This is not a model interpretation and not a diagnosis.`
        : `The public ${dataset} release lists no reference label for this scan. This is not a model interpretation.`,
      limitations:
        `Source: ${dataset} public research sample. The labels above are the dataset's own annotations (${datasetLabelText(study)}). No inference service read this image, and no probability, score, or measurement was fabricated. Research use only — not for clinical decision-making. The release publishes no examination date, clinical report, or diagnosis for this patient.`,
    };
  }

  const source = `${modelName} ${modelVersion}`;

  const described = findings.map((f) => {
    const probability = f.probability === null ? "probability not reported" : `probability ${f.probability.toFixed(2)}`;
    const uncertainty = f.uncertainty === null ? "" : `, uncertainty ${f.uncertainty.toFixed(2)}`;
    const flag = f.uncertain ? " (uncertain — review)" : "";
    return `${f.label}${f.location ? ` · ${f.location}` : ""}: ${probability}${uncertainty} — ${source}.${flag}`;
  });

  const lines = findings.length
    ? described
    : [`No class above the reporting threshold was returned by the model — ${source}.`];

  const top = findings
    .filter((f) => f.probability !== null)
    .sort((a, b) => b.probability - a.probability)[0];

  const impression = !findings.length
    ? `No abnormality above the reporting threshold on this ${study.modality} study. No measurement or lesion tracking applies to a classification task.`
    : top
      ? `${top.label}${top.location ? ` (${top.location})` : ""} is the leading classification at probability ${top.probability.toFixed(2)}${top.uncertain ? ", reported as uncertain" : ""}. Classification output only — no localisation or measurement is implied.`
      : `${findings[0].label} reported by the model without a calibrated probability. Classification output only.`;

  const baselineLimitations = `Automated ${model.task_label.toLowerCase()} from ${modelName} ${modelVersion} on a research prototype. The model is not clinically validated, returns no localisation, and every output requires radiologist review before any clinical use.`;

  // Provenance for an imported research sample, and the dataset's own label is
  // named as a dataset annotation so it is never read as model output.
  const limitations = study.dataset_name
    ? `${baselineLimitations} Source: ${study.dataset_name} research sample from the public release. The dataset's reference annotation for this scan is ${datasetLabelText(study)} — a dataset label, not model output. The release publishes no examination date, clinical report or diagnosis for this patient.`
    : baselineLimitations;

  return {
    findings: lines,
    comparisonText:
      "Classification tasks produce no measurable lesion, so no interval comparison is generated. Prior studies remain available for side-by-side review.",
    impression,
    limitations,
  };
}

export async function runAnalysisPipeline(store, _user, studyId) {
  const study = await store.entities.ImagingStudy.get(studyId);
  const patient = await store.entities.Patient.get(study.patient_id).catch(() => null);
  const { model, reason: routeReason } = resolveStudyModality(study);
  const config = model ? modelConfig(model) : null;

  const run = await store.entities.AnalysisRun.create({
    patient_id: study.patient_id,
    study_id: study.id,
    deidentified_id: study.deidentified_id || patient?.deidentified_id,
    status: "running",
    inference_mode: "reference_demo",
    modality_key: model?.key || null,
    task: model?.task || null,
    model_name: config?.model_name || model?.task_label || "No model routed",
    model_version: "—",
    stages: initialStages(model),
    started_at: now(),
  });

  let stages = run.stages;
  const persist = async (patch) => {
    stages = patch.stages || stages;
    await store.entities.AnalysisRun.update(run.id, { ...patch, stages });
    return stages;
  };

  stages = setStage(
    stages,
    "received",
    "done",
    `${study.modality} · ${study.slice_count ? `${study.slice_count} slices` : "single image"}`,
  );
  await persist({ stages });

  // 1. metadata validation. A dataset sample has no examination date by design,
  // so its documented scan order stands in for the date requirement.
  const hasMetadata = Boolean(
    study.modality &&
      (study.study_date || Number.isFinite(Number(study.dataset_sequence))) &&
      (study.slice_count || study.file_uri),
  );
  if (!hasMetadata) {
    stages = setStage(stages, "validated", "failed", "Missing required image metadata");
    await persist({
      stages,
      status: "failed",
      error: "Study metadata is incomplete (modality, date or image/slice count missing).",
      completed_at: now(),
    });
    await store.entities.ImagingStudy.update(study.id, { status: "failed" });
    return { ok: false, runId: run.id, status: "failed", error: "Study metadata is incomplete." };
  }
  stages = setStage(
    stages,
    "validated",
    "done",
    study.file_uri
      ? `File stored privately · ${study.file_name || "unnamed"}${
          study.file_size ? ` · ${Math.max(1, Math.round(study.file_size / 1024))} KB` : ""
        }`
      : "Reference case metadata verified",
  );
  await persist({ stages });
  await store.entities.ImagingStudy.update(study.id, { status: "processing" });

  // 2. routing gate — an unsupported scan type stops here, with a reason
  if (!model) {
    stages = setStage(stages, "modality", "failed", routeReason);
    await persist({ stages, status: "failed", error: routeReason, completed_at: now() });
    await store.entities.ImagingStudy.update(study.id, { status: "failed" });
    return { ok: false, runId: run.id, status: "failed", error: routeReason };
  }
  stages = setStage(
    stages,
    "modality",
    "done",
    `${model.label} → ${model.task_label}${config?.configured ? " · model connected" : " · no model connected"}`,
  );
  await persist({ stages, modality_key: model.key, task: model.task });

  // 3. inference
  stages = setStage(
    stages,
    "inference",
    "running",
    config?.configured ? `${model.label} model · ${config.endpoint_host}` : `no ${model.label} endpoint configured`,
  );
  await persist({ stages });

  let result = null;
  let mode = "reference_demo";

  if (config?.configured) {
    try {
      result = await inferStudy(store, model, config, study);
      mode = "external_api";
      stages = setStage(stages, "inference", "done", `${result.model_name} ${result.model_version} · ${model.task}`);
    } catch (error) {
      stages = setStage(stages, "inference", "failed", error.message);
      await persist({
        stages,
        status: "failed",
        inference_mode: "external_api",
        error: error.message,
        completed_at: now(),
      });
      await store.entities.ImagingStudy.update(study.id, { status: "failed" });
      return { ok: false, runId: run.id, status: "failed", error: error.message };
    }
  } else if (canUseNihReferenceDemo(study, model, config)) {
    result = nihReferenceFindings(study, model);
    mode = "reference_demo";
    stages = setStage(
      stages,
      "inference",
      "done",
      "No model connected — public NIH ChestX-ray14 reference labels loaded. No probabilities assigned.",
    );
  } else if (
    model.output === "lesions" &&
    Array.isArray(study.reference_annotations) &&
    study.reference_annotations.length > 0
  ) {
    // Bundled reference annotations exist only for CT demonstration cases.
    result = {
      model_name: "Reference annotation set",
      model_version: "reference-demo-v1",
      model_task: model.task,
      model_modality: model.canonical_modality,
      uncertainty: null,
      findings: [],
      lesions: study.reference_annotations,
    };
    stages = setStage(stages, "inference", "blocked", "No model connected — bundled reference annotations loaded instead");
  } else {
    const missing = `${model.secret_prefix}_URL`;
    const missingKey = `${model.secret_prefix}_KEY`;
    stages = setStage(stages, "inference", "blocked", `${model.label} inference not configured`);
    await persist({
      stages,
      status: "not_configured",
      inference_mode: "reference_demo",
      error: `${model.label} inference not configured — set ${missing} to connect this scan type. ${missingKey} is optional and only needed if that service requires a key. Other scan types are unaffected.`,
      completed_at: now(),
    });
    await store.entities.ImagingStudy.update(study.id, { status: "validated" });
    return {
      ok: false,
      runId: run.id,
      status: "not_configured",
      error: `${model.label} inference not configured.`,
    };
  }

  await persist({
    stages,
    inference_mode: mode,
    model_name: result.model_name,
    model_version: result.model_version,
    model_source: mode,
    modality_key: model.key,
    task: model.task,
    uncertainty: result.uncertainty ?? null,
    findings: result.findings || [],
  });

  const baseReport = {
    patient_id: study.patient_id,
    study_id: study.id,
    analysis_id: run.id,
    study_identifier: study.deidentified_id || study.accession || study.id,
    exam_date: examDateLabel(study),
    modality: study.modality,
    model_task: model.task,
    status: "awaiting_validation",
    model_version: `${result.model_name} ${result.model_version}`,
  };

  // ── 4a. classification tasks: probabilities only, no measurements ──────────
  if (model.output === "findings") {
    stages = setStage(stages, "segmentation", "blocked", "Not applicable — classification task");
    await persist({ stages });
    stages = setStage(
      stages,
      "measurements",
      "done",
      mode === "reference_demo"
        ? `${result.findings.length} dataset label(s) recorded. No probabilities assigned.`
        : `${result.findings.length} class prediction(s) recorded`,
    );
    await persist({ stages });
    stages = setStage(stages, "comparison", "blocked", "Classification output has no lesion to compare");
    await persist({ stages });

    const body = buildClassificationReport({
      study,
      model,
      findings: result.findings,
      mode,
      modelName: result.model_name,
      modelVersion: result.model_version,
    });

    await store.entities.Lesion.deleteMany({ study_id: study.id });
    await store.entities.Report.deleteMany({ study_id: study.id });
    const referenceDemo = mode === "reference_demo";
    const report = await store.entities.Report.create({
      ...baseReport,
      report_type: "study",
      title: referenceDemo
        ? `NIH reference labels · ${study.deidentified_id || examDateLabel(study)}`
        : `Preliminary ${study.modality} report · ${study.deidentified_id || study.study_date}`,
      technique: study.technique || "PA chest radiograph",
      findings: body.findings,
      inference_mode: mode,
      // A reference demo has labels and no scores, so it stores no score rows.
      // A configured model stores the numbers it returned, including an explicit 0,
      // and leaves a missing probability null rather than turning it into 0.
      score_rows: referenceDemo
        ? []
        : (result.findings || []).map((finding) => ({
          label: finding.label,
          current_score: Number.isFinite(finding.probability) ? finding.probability : null,
          uncertainty: Number.isFinite(finding.uncertainty) ? finding.uncertainty : null,
          uncertain: Boolean(finding.uncertain),
        })),
      comparison_text: body.comparisonText,
      impression: body.impression,
      limitations: body.limitations,
    });
    stages = setStage(stages, "report", "done", "Structured classification report drafted");
    await persist({ stages });

    await store.entities.ImagingStudy.update(study.id, { status: "analyzed" });
    await store.entities.Notification.create({
      title: referenceDemo
        ? `NIH reference labels stored · ${study.deidentified_id || examDateLabel(study)}`
        : `Preliminary ${study.modality} report ready · ${study.deidentified_id || study.study_date}`,
      body: body.impression,
      route: "/reports",
      read: false,
      severity: "warning",
    });
    stages = setStage(
      stages,
      "review",
      "done",
      referenceDemo ? "Dataset labels stored for review. Not model output." : "Report queued for clinical validation",
    );
    await persist({ stages, status: "review_required", summary: body.impression, completed_at: now() });

    return {
      ok: true,
      runId: run.id,
      reportId: report.id,
      comparisonId: null,
      status: "review_required",
      mode,
      task: model.task,
    };
  }

  // ── 4b. detection / segmentation: measurements, then interval comparison ──
  stages = setStage(
    stages,
    "segmentation",
    "done",
    mode === "reference_demo" ? "Reference outlines applied" : "Masks returned by inference service",
  );
  await persist({ stages });

  await store.entities.Lesion.deleteMany({ study_id: study.id });

  const written = [];
  for (const raw of result.lesions) {
    const diameter = Number(Number(raw.diameter_mm).toFixed(1));
    const volume = raw.volume_mm3 ? Number(raw.volume_mm3) : volumeFromDiameter(diameter);
    const lesion = await store.entities.Lesion.create({
      patient_id: study.patient_id,
      study_id: study.id,
      analysis_id: run.id,
      modality_key: model.key,
      label: raw.label || "Pulmonary lesion",
      location: raw.location || "Unspecified segment",
      diameter_mm: diameter,
      volume_mm3: Math.round(volume),
      confidence: Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : null,
      uncertainty: Number.isFinite(Number(raw.uncertainty)) ? Number(raw.uncertainty) : null,
      measurement_basis: mode === "reference_demo" ? "reference_annotation" : "model_segmentation",
      slice_index: raw.slice_index ?? null,
      pos_x: raw.pos_x ?? null,
      pos_y: raw.pos_y ?? null,
      pos_r: raw.pos_r ?? null,
      model_version: `${result.model_name} ${result.model_version}`,
      verified: false,
      is_reference: mode === "reference_demo",
    });
    written.push(lesion);
  }
  stages = setStage(
    stages,
    "measurements",
    "done",
    written.length ? `${written.length} finding${written.length === 1 ? "" : "s"} recorded` : "No finding above threshold",
  );
  await persist({ stages });

  const { comparison, prior } = written.length
    ? await buildComparison(store, study, written)
    : { comparison: null, prior: null };
  stages = setStage(
    stages,
    "comparison",
    "done",
    written.length
      ? comparison
        ? `Compared with ${prior?.study_date} study`
        : "No earlier analysed study found"
      : "No measurable lesion to compare",
  );
  await persist({ stages });

  // 5. preliminary report
  const body = buildLesionReport({
    study,
    model,
    lesions: written,
    comparison,
    mode,
    modelName: result.model_name,
    modelVersion: result.model_version,
  });
  await store.entities.Report.deleteMany({ study_id: study.id });
  const report = await store.entities.Report.create({
    ...baseReport,
    report_type: "study",
    title: `Preliminary ${study.modality} report · ${study.deidentified_id || study.study_date}`,
    technique: study.technique || "CT chest, axial reconstruction",
    findings: body.findings,
    comparison_text: body.comparisonText,
    impression: body.impression,
    limitations: body.limitations,
  });
  stages = setStage(stages, "report", "done", "Structured report drafted from recorded outputs");
  await persist({ stages });

  // 6. review gate
  await store.entities.ImagingStudy.update(study.id, { status: "analyzed" });
  await store.entities.Notification.create({
    title: `Preliminary ${study.modality} report ready · ${study.deidentified_id || study.study_date}`,
    body: body.impression,
    route: "/reports",
    read: false,
    severity: "warning",
  });
  stages = setStage(stages, "review", "done", "Report queued for clinical validation");
  await persist({ stages, status: "review_required", summary: body.impression, completed_at: now() });

  return {
    ok: true,
    runId: run.id,
    reportId: report.id,
    comparisonId: comparison?.id || null,
    status: "review_required",
    mode,
    task: model.task,
  };
}