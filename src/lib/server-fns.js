import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DEMO_REVIEWER } from "@/lib/demo-user";
import { ENTITY_NAMES } from "@/lib/records-shared";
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
import { ensureNihSeed } from "@/lib/seed.server";
import { getStore } from "@/lib/store.server";
import { runRecordQuery, storeUpload } from "@/lib/records-api.server";

const QueryValue = z.union([z.string().max(500), z.number().finite(), z.boolean(), z.null()]);

async function readyStore() {
  await ensureNihSeed();
  return getStore();
}

export const queryRecords = createServerFn({ method: "POST" })
  .validator(
    z.object({
      entity: z.enum(ENTITY_NAMES),
      op: z.enum(["list", "filter", "get", "create", "update", "delete"]),
      sort: z.string().regex(/^-?[A-Za-z_][A-Za-z0-9_]*$/).optional(),
      limit: z.number().int().positive().max(500).optional(),
      id: z.string().min(1).max(80).optional(),
      query: z.record(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/), QueryValue).optional(),
      data: z.record(z.string().max(64), z.unknown()).optional(),
    }),
  )
  .handler(async ({ data }) => runRecordQuery(await readyStore(), data));

export const uploadStudyFile = createServerFn({ method: "POST" })
  .validator((input) => {
    if (!(input instanceof FormData)) throw new Error("Expected a file upload.");
    const file = input.get("file");
    if (!(file instanceof File)) throw new Error("Choose an image file to upload.");
    return { file };
  })
  .handler(async ({ data }) => storeUpload(await getStore(), data.file));

export const getInferenceStatus = createServerFn({ method: "GET" })
  .handler(async () => getInferenceState());

export const runAnalysis = createServerFn({ method: "POST" })
  .validator(z.object({ studyId: z.string().min(1).max(64) }))
  .handler(async ({ data }) => runAnalysisPipeline(await readyStore(), DEMO_REVIEWER, data.studyId));

const StudyPair = z.object({
  priorId: z.string().min(1).max(64),
  currentId: z.string().min(1).max(64),
});

export const previewComparison = createServerFn({ method: "POST" })
  .validator(StudyPair)
  .handler(async ({ data }) => {
    const store = await readyStore();
    const built = await collectComparison(store, data);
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
  .validator(StudyPair)
  .handler(async ({ data }) => {
    const saved = await persistComparison(await readyStore(), data);
    if (!saved.ok) return saved;
    return { ok: true, comparisonId: saved.comparison.id, rows: saved.rows };
  });

export const addComparisonMeasurement = createServerFn({ method: "POST" })
  .validator(
    z.object({
      comparisonId: z.string().min(1).max(64),
      label: z.string().min(1).max(120),
      value_mm: z.number().positive().max(1000),
      note: z.string().max(300).optional().default(""),
    }),
  )
  .handler(async ({ data }) => {
    const result = await addMeasurement(await readyStore(), DEMO_REVIEWER, data);
    if (!result.ok) return result;
    return { ok: true, comparison: result.comparison };
  });

export const createComparisonReport = createServerFn({ method: "POST" })
  .validator(z.object({ comparisonId: z.string().min(1).max(64) }))
  .handler(async ({ data }) => buildComparisonReport(await readyStore(), data));

export const localizePneumonia = createServerFn({ method: "POST" })
  .validator(z.object({ studyId: z.string().min(1).max(64) }))
  .handler(async ({ data }) => runPneumoniaLocalization(await readyStore(), data.studyId));

export const importSamplePatients = createServerFn({ method: "POST" })
  .handler(async () => {
    await ensureNihSeed();
    return importNihSamples(await getStore());
  });
