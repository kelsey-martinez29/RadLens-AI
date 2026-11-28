import { resolveStudyModality } from "@/lib/modalities";
import { datasetLabelText, examShortLabel, studyOrderKey } from "@/lib/nih-dataset";

// Chest X-ray comparison workspace, server only.
// Everything here is built from stored AnalysisRun output — no model is called,
// and no score is invented. A class probability is a prediction, never a
// confirmed diagnosis, so a score difference is reported as a score difference
// and never as progression.

const ACTIVE_MODEL_KEY = "chest_xray";
const ACTIVE_MODALITY = "X-ray";

const finite = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
const round = (value, digits = 3) => {
  const number = finite(value);
  return number === null ? null : Number(number.toFixed(digits));
};
const fmt = (value, digits = 2) => {
  const number = finite(value);
  return number === null ? "—" : number.toFixed(digits);
};
const signed = (value, digits = 2) => {
  const number = finite(value);
  return number === null ? "—" : `${number > 0 ? "+" : ""}${number.toFixed(digits)}`;
};

async function loadStudy(base44, id) {
  if (!id) return null;
  try {
    return await base44.entities.ImagingStudy.get(id);
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}

// The latest run for a study that actually recorded class probabilities.
async function scoredRun(base44, studyId) {
  const runs = await base44.entities.AnalysisRun.filter({ study_id: studyId });
  return (
    runs
      .filter((run) => Array.isArray(run.findings) && run.findings.length > 0)
      .sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")))[0] || null
  );
}

function compareScoreRows(priorFindings = [], currentFindings = []) {
  const map = new Map();

  for (const finding of priorFindings) {
    const score = finite(finding?.probability);
    if (!finding?.label || score === null) continue;
    map.set(finding.label, {
      label: finding.label,
      prior_score: score,
      prior_uncertain: Boolean(finding.uncertain),
      threshold: finite(finding.threshold),
    });
  }

  for (const finding of currentFindings) {
    const score = finite(finding?.probability);
    if (!finding?.label || score === null) continue;
    const row = map.get(finding.label) || {
      label: finding.label,
      prior_score: null,
      prior_uncertain: false,
      threshold: null,
    };
    row.current_score = score;
    row.current_uncertain = Boolean(finding.uncertain);
    if (finite(finding.threshold) !== null) row.threshold = finite(finding.threshold);
    map.set(finding.label, row);
  }

  return [...map.values()]
    .map((row) => {
      const prior = finite(row.prior_score);
      const current = finite(row.current_score);
      return {
        label: row.label,
        prior_score: prior,
        current_score: current,
        delta: prior !== null && current !== null ? round(current - prior, 3) : null,
        prior_uncertain: Boolean(row.prior_uncertain),
        current_uncertain: Boolean(row.current_uncertain),
        reported_by_both: prior !== null && current !== null,
        threshold: row.threshold ?? null,
      };
    })
    .sort((a, b) => Math.max(b.current_score ?? -1, b.prior_score ?? -1) - Math.max(a.current_score ?? -1, a.prior_score ?? -1));
}

function checkModelCompatibility(priorRun, currentRun) {
  const priorTask = priorRun?.task || null;
  const currentTask = currentRun?.task || null;
  if (!priorTask || !currentTask) {
    return { ok: false, error: "One of these analyses does not record which model task produced it, so their findings cannot be compared." };
  }
  if (priorTask !== currentTask) {
    return {
      ok: false,
      error: `These studies were analysed by different tasks (${priorTask} vs ${currentTask}). Comparison requires the same model task on both examinations.`,
    };
  }

  const priorName = priorRun.model_name || "unnamed model";
  const currentName = currentRun.model_name || "unnamed model";
  if (priorName !== currentName) {
    return {
      ok: false,
      error: `These studies were read by different models (${priorName} vs ${currentName}). Comparison is only available when the same model produced both results.`,
    };
  }

  const priorVersion = priorRun.model_version || "unreported";
  const currentVersion = currentRun.model_version || "unreported";
  const sameVersion = priorVersion === currentVersion;

  return {
    ok: true,
    same_version: sameVersion,
    note: sameVersion
      ? `${priorName} ${priorVersion} produced both results — class labels and scores are directly comparable.`
      : `Same model, different versions (prior ${priorVersion}, current ${currentVersion}). Labels are comparable, but scores are not calibrated across versions.`,
  };
}

export async function collectComparison(base44, { priorId, currentId }) {
  if (!priorId || !currentId) {
    return { ok: false, error: "Select both a prior and a current chest X-ray study." };
  }
  if (priorId === currentId) {
    return { ok: false, error: "The prior and current exam cannot be the same study — select two different examinations." };
  }

  const [prior, current] = await Promise.all([loadStudy(base44, priorId), loadStudy(base44, currentId)]);
  if (!prior || !current) {
    return { ok: false, error: "One of the selected studies could not be loaded. It may have been removed." };
  }
  if (prior.patient_id !== current.patient_id) {
    return { ok: false, error: "These studies belong to different patients, so they cannot be compared." };
  }
  // Ordering follows the examination date, or — for an imported dataset sample
  // that publishes no dates — the dataset's own documented scan order.
  if (studyOrderKey(prior) > studyOrderKey(current)) {
    return {
      ok: false,
      error: "The prior study comes after the current study in the documented order. Swap the two studies and try again.",
    };
  }

  const priorRoute = resolveStudyModality(prior);
  const currentRoute = resolveStudyModality(current);
  if (priorRoute.model?.key !== ACTIVE_MODEL_KEY || currentRoute.model?.key !== ACTIVE_MODEL_KEY) {
    return {
      ok: false,
      error: `Only chest X-ray comparisons are active. CT and MRI keep their existing configuration but are paused — choose two ${ACTIVE_MODALITY} studies.`,
    };
  }

  const [priorRun, currentRun] = await Promise.all([scoredRun(base44, prior.id), scoredRun(base44, current.id)]);
  if (!priorRun) {
    return {
      ok: false,
      error: `No saved model results for the prior study (${examShortLabel(prior)}). Run its chest X-ray analysis first — comparisons use stored results only.`,
    };
  }
  if (!currentRun) {
    return {
      ok: false,
      error: `No saved model results for the current study (${examShortLabel(current)}). Run its chest X-ray analysis first — comparisons use stored results only.`,
    };
  }

  const compatibility = checkModelCompatibility(priorRun, currentRun);
  if (!compatibility.ok) return { ok: false, error: compatibility.error };

  const rows = compareScoreRows(priorRun.findings, currentRun.findings);
  if (!rows.length) {
    return { ok: false, error: "Neither analysis stored class probabilities, so there is nothing to compare." };
  }

  return {
    ok: true,
    prior,
    current,
    priorRun,
    currentRun,
    rows,
    compatibility,
    reportedByBoth: rows.filter((row) => row.reported_by_both).length,
  };
}

function summaryFor(rows) {
  const lead = rows
    .filter((row) => row.current_score !== null)
    .sort((a, b) => b.current_score - a.current_score)[0];
  const both = rows.filter((row) => row.reported_by_both).length;
  return lead
    ? `${lead.label} leads the current exam at ${fmt(lead.current_score)} (prior ${fmt(lead.prior_score)}). ${both} of ${rows.length} classes reported on both exams.`
    : `${rows.length} classes recorded; none with scores on both exams.`;
}

// Dataset reference labels are annotations published with the source dataset,
// so they are named as such and kept apart from the model's own class scores.
function datasetNote(prior, current) {
  const names = [...new Set([prior?.dataset_name, current?.dataset_name].filter(Boolean))];
  if (!names.length) return "";
  return ` Dataset reference labels (published with ${names.join(" / ")}, not model output) — prior: ${datasetLabelText(prior)}; current: ${datasetLabelText(current)}. The release publishes no examination date, clinical report or diagnosis for either examination.`;
}

// Creates or refreshes the stored comparison record for one study pair, so the
// pair is linked to both studies rather than recomputed at read time.
export async function persistComparison(base44, { priorId, currentId }) {
  const built = await collectComparison(base44, { priorId, currentId });
  if (!built.ok) return built;

  const { prior, current, priorRun, currentRun, rows, compatibility } = built;
  const payload = {
    patient_id: current.patient_id,
    prior_study_id: prior.id,
    current_study_id: current.id,
    prior_date: examShortLabel(prior),
    current_date: examShortLabel(current),
    modality: current.modality,
    comparison_type: "classification",
    model_key: ACTIVE_MODEL_KEY,
    task: currentRun.task,
    model_name: currentRun.model_name,
    model_version: currentRun.model_version,
    prior_model_version: priorRun.model_version,
    compatible: true,
    compatibility_note: compatibility.note,
    geometry_supported: false,
    status: "compatible",
    score_rows: rows,
    findings_summary: summaryFor(rows),
    uncertain: rows.some((row) => row.current_uncertain),
    match_basis: "Class labels matched by name — both exams were read by the same model task.",
    notes: "Chest X-ray classification comparison. Scores are model probabilities, not measurements or confirmed diagnoses.",
  };

  const existing = await base44.entities.Comparison.filter({
    prior_study_id: prior.id,
    current_study_id: current.id,
  });
  const record = existing.length
    ? await base44.entities.Comparison.update(existing[0].id, payload)
    : await base44.entities.Comparison.create(payload);

  return { ok: true, comparison: record, rows, compatibility };
}

export async function addMeasurement(base44, user, { comparisonId, label, value_mm, note }) {
  const comparison = await base44.entities.Comparison.get(comparisonId).catch((error) => {
    if (error?.status === 404) return null;
    throw error;
  });
  if (!comparison) return { ok: false, error: "Comparison record not found. Save the comparison first." };

  const entry = {
    label: String(label || "").trim().slice(0, 120),
    value_mm: Number(Number(value_mm).toFixed(2)),
    note: String(note || "").trim().slice(0, 300),
    verified: true,
    entered_by: user?.full_name || user?.email || "Reviewer",
    entered_at: new Date().toISOString(),
  };
  if (!entry.label) return { ok: false, error: "Name the structure or finding you measured." };
  if (!Number.isFinite(entry.value_mm) || entry.value_mm <= 0) {
    return { ok: false, error: "Enter the measured diameter in millimetres." };
  }

  const existing = Array.isArray(comparison.manual_measurements) ? comparison.manual_measurements : [];
  const updated = await base44.entities.Comparison.update(comparisonId, {
    manual_measurements: [...existing, entry],
  });
  return { ok: true, comparison: updated };
}

// Builds the comparison report from the stored comparison only: class rows that
// both exams reported, plus measurements a reviewer entered and verified.
export async function buildComparisonReport(base44, { comparisonId }) {
  const comparison = await base44.entities.Comparison.get(comparisonId).catch((error) => {
    if (error?.status === 404) return null;
    throw error;
  });
  if (!comparison) return { ok: false, error: "Comparison record not found. Save the comparison first." };

  const rows = Array.isArray(comparison.score_rows) ? comparison.score_rows : [];
  if (!rows.length) return { ok: false, error: "This comparison stored no model scores, so no report can be generated." };

  const [prior, current] = await Promise.all([
    loadStudy(base44, comparison.prior_study_id),
    loadStudy(base44, comparison.current_study_id),
  ]);
  if (!prior || !current) {
    return { ok: false, error: "One of the compared studies is no longer available, so the report cannot be generated." };
  }

  const both = rows.filter((row) => row.reported_by_both);
  const measurements = (comparison.manual_measurements || []).filter(
    (entry) => entry?.verified && Number.isFinite(Number(entry.value_mm)),
  );

  const source = `${comparison.model_name || "model"} ${comparison.model_version || "version unreported"}`;

  const findings = both.map((row) => {
    const flags = [];
    if (row.current_uncertain) flags.push("current exam flagged uncertain");
    if (row.prior_uncertain) flags.push("prior exam flagged uncertain");
    return `${row.label}: prior ${fmt(row.prior_score)} → current ${fmt(row.current_score)} (Δ ${signed(row.delta)}) — ${source}${flags.length ? `, ${flags.join(", ")}` : ""}.`;
  });

  const lead = rows
    .filter((row) => Number.isFinite(Number(row.current_score)))
    .sort((a, b) => Number(b.current_score) - Number(a.current_score))[0];

  const impression = lead
    ? `${lead.label} is the highest-scoring class on the current examination at ${fmt(lead.current_score)} (prior ${fmt(lead.prior_score)}, Δ ${signed(lead.delta)}). ` +
      "Differences in model classification scores describe model output only: they are not evidence of disease progression, regression, or tumour growth, and this model produces no localisation or measurement."
    : "No class probability was recorded on the current examination.";

  const limitations =
    "Chest X-ray classification returns class probabilities only — no localisation, segmentation, or anatomical measurement — so no size, volume, or growth assessment is possible from these examinations. " +
    "Scores are not calibrated for change detection between examinations, and a difference of any size does not confirm or exclude disease. " +
    `${comparison.compatibility_note || ""} ` +
    (prior.dataset_name || current.dataset_name
      ? "Both examinations come from a public research dataset release that publishes no examination dates and no radiology reports, so no clinical interval history exists for this pair. "
      : "") +
    "Generated by a research prototype that is not a medical device and is not clinically validated; radiologist review is required.";

  const manualSummary = measurements.length
    ? measurements
        .map((entry) => `${entry.label}: ${Number(entry.value_mm).toFixed(1)} mm${entry.note ? ` — ${entry.note}` : ""} (verified by ${entry.entered_by || "reviewer"}).`)
        .join(" ")
    : "No manually verified measurements were entered for this pair. Chest X-ray output has no measurement basis of its own.";

  const payload = {
    patient_id: comparison.patient_id,
    study_id: current.id,
    prior_study_id: prior.id,
    comparison_id: comparison.id,
    report_type: "comparison",
    study_identifier: `${current.deidentified_id || prior.deidentified_id || "study"} · ${examShortLabel(prior)} → ${examShortLabel(current)}`,
    title: `Preliminary chest X-ray comparison · ${examShortLabel(prior)} → ${examShortLabel(current)}`,
    exam_date: examShortLabel(current),
    modality: current.modality || ACTIVE_MODALITY,
    model_task: comparison.task,
    technique: `Current: ${current.technique || "chest radiograph"}. Prior: ${prior.technique || "chest radiograph"}.`,
    findings,
    score_rows: rows,
    manual_measurements: measurements,
    comparison_text:
      `Current examination of ${examShortLabel(current)} (${current.accession || current.deidentified_id || current.id}) compared with the prior examination of ${examShortLabel(prior)} (${prior.accession || prior.deidentified_id || prior.id}). ` +
      `${both.length} of ${rows.length} model classes were reported on both examinations; classes reported on one examination only are excluded from the comparison. ${manualSummary}` +
      datasetNote(prior, current),
    impression,
    limitations,
    status: "awaiting_validation",
    model_version: source,
  };

  const existing = await base44.entities.Report.filter({ comparison_id: comparison.id });
  const report = existing.length
    ? await base44.entities.Report.update(existing[0].id, payload)
    : await base44.entities.Report.create(payload);
  await base44.entities.Comparison.update(comparison.id, { report_id: report.id });

  return { ok: true, reportId: report.id };
}