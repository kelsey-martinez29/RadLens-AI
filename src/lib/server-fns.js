import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { runAnalysisPipeline } from "@/lib/analysis.server";
import { getInferenceState } from "@/lib/inference.server";
import {
  collectComparison,
  persistComparison,
  addMeasurement,
  buildComparisonReport,
} from "@/lib/comparison.server";
import { importNihSamples } from "@/lib/nih-samples.server";
import { runPneumoniaLocalization } from "@/lib/pneumonia-localize.server";

export const getInferenceStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => getInferenceState());

export const runAnalysis = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ studyId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    return runAnalysisPipeline(context.getBase44(), context.user, data.studyId);
  });

const StudyPair = z.object({
  priorId: z.string().min(1).max(64),
  currentId: z.string().min(1).max(64),
});

// Read-only preview: the rows shown before anything is stored.
export const previewComparison = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(StudyPair)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const built = await collectComparison(base44, data);
    if (!built.ok) return built;
    return {
      ok: true,
      rows: built.rows,
      compatibility: built.compatibility,
      reportedByBoth: built.reportedByBoth,
      prior: { id: built.prior.id, date: built.prior.study_date, status: built.prior.status },
      current: { id: built.current.id, date: built.current.study_date, status: built.current.status },
    };
  });

export const saveComparison = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(StudyPair)
  .handler(async ({ data, context }) => {
    const saved = await persistComparison(context.getBase44(), data);
    if (!saved.ok) return saved;
    return { ok: true, comparisonId: saved.comparison.id, rows: saved.rows };
  });

export const addComparisonMeasurement = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      comparisonId: z.string().min(1).max(64),
      label: z.string().min(1).max(120),
      value_mm: z.number().positive().max(1000),
      note: z.string().max(300).optional().default(""),
    }),
  )
  .handler(async ({ data, context }) => {
    const result = await addMeasurement(context.getBase44(), context.user, data);
    if (!result.ok) return result;
    return { ok: true, comparison: result.comparison };
  });

export const createComparisonReport = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ comparisonId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    return buildComparisonReport(context.getBase44(), data);
  });

// Pneumonia opacity localization through the chest X-ray service's /localize
// endpoint. Separate from /infer: it stores a mask, never a measurement.
export const localizePneumonia = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ studyId: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => runPneumoniaLocalization(context.getBase44(), data.studyId));

// Loads the fixed NIH ChestX-ray14 sample. Re-running it only adds scans that
// are not stored yet, so the button can be pressed any number of times.
export const importSamplePatients = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => importNihSamples(context.getBase44()));