import { NIH_DATASET } from "@/lib/nih-dataset";
import { importNihSamples } from "@/lib/nih-samples.server";
import { secretGet } from "@/lib/env.server";
import { getStore } from "@/lib/store.server";

let pending = null;

// Loads the public NIH sample the first time the workstation asks for data.
// A failed fetch clears the latch so the Load button can try again.
export function ensureNihSeed() {
  if (secretGet("RADLENS_SKIP_SEED") === "1") return Promise.resolve({ skipped: true });
  if (!pending) {
    pending = seed().catch((error) => {
      pending = null;
      console.error(`NIH sample seed failed: ${error?.message || error}`);
      return { ok: false, error: error?.message || "seed failed" };
    });
  }
  return pending;
}

async function seed() {
  const store = await getStore();
  const existing = await store.entities.Patient.filter({ dataset_name: NIH_DATASET });
  if (existing.length) return { skipped: true, patients: existing.length };
  return importNihSamples(store);
}
