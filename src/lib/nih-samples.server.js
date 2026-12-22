import { NIH_DATASET, NIH_SOURCE, labelNames } from "@/lib/nih-dataset";
import { sniffImageBytes } from "@/lib/uploads";

// Imports a small, fixed sample of real de-identified patients from the public
// Hugging Face release of NIH ChestX-ray14. Only the rows the dataset viewer
// returns for these patient ids are fetched — never the 45 GB collection — and
// only the fields the release actually publishes are stored. The release has no
// examination dates, so study_date stays empty and the dataset's own scan order
// (scan_id) is kept as the follow-up sequence.

const DATASET = "chehablab/NIHChestXR";
const ROWS_ENDPOINT = "https://datasets-server.huggingface.co/rows";
const SAMPLE_PATIENT_IDS = ["1", "3", "5", "8"];
const MAX_SCANS_PER_PATIENT = 2;

async function datasetRows(offset, length) {
  const url = `${ROWS_ENDPOINT}?dataset=${encodeURIComponent(DATASET)}&config=default&split=train&offset=${offset}&length=${length}`;
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const hint = response.status === 429 ? " The public dataset viewer is rate-limited right now — try again shortly." : "";
    throw new Error(`The NIH dataset viewer answered ${response.status}.${hint}`);
  }
  const body = await response.json();
  const rows = Array.isArray(body?.rows) ? body.rows : [];
  return rows.map((entry) => entry?.row).filter(Boolean);
}

// One request covers the first patients of the release; their scans are
// contiguous in the viewer's order, so no per-patient search endpoint is needed.
async function sampleCases() {
  const rows = await datasetRows(0, 100);
  const byPatient = new Map();
  for (const row of rows) {
    const id = String(row?.patient_id ?? "");
    if (!id) continue;
    if (!byPatient.has(id)) byPatient.set(id, []);
    byPatient.get(id).push(row);
  }

  const cases = [];
  for (const id of SAMPLE_PATIENT_IDS) {
    const scans = (byPatient.get(id) || [])
      .filter((row) => row?.image?.src)
      .sort((a, b) => Number(a.scan_id) - Number(b.scan_id));
    if (scans.length < 2) continue; // a follow-up series needs at least two scans
    cases.push({ datasetPatientId: id, scans: scans.slice(0, MAX_SCANS_PER_PATIENT) });
    if (cases.length === 5) break;
  }
  if (!cases.length) {
    throw new Error(
      "The dataset viewer returned no patient with at least two scans, so nothing was imported. No sample records were created.",
    );
  }
  return cases;
}

function patientPayload(datasetPatientId, firstScan) {
  const age = Number(firstScan?.age);
  return {
    deidentified_id: `NIH-CXR-${datasetPatientId}`,
    age: Number.isFinite(age) && age > 0 && age < 120 ? age : undefined,
    sex: firstScan?.sex === "M" ? "male" : firstScan?.sex === "F" ? "female" : "other",
    diagnosis: `${NIH_DATASET} research sample`,
    stage: "—",
    status: "new_baseline",
    is_demo: true,
    dataset_name: NIH_DATASET,
    dataset_patient_id: String(datasetPatientId),
    notes:
      `Imported from the public ${NIH_DATASET} dataset (CC0, Hugging Face release). Original patient_id ${datasetPatientId}. ` +
      "This release publishes no examination dates, clinical reports or diagnoses — only its own reference labels, which are shown separately from AI output.",
  };
}

export async function importNihSamples(store) {
  const cases = await sampleCases();
  const summary = {
    dataset: NIH_DATASET,
    patients: cases.length,
    importedPatients: 0,
    importedStudies: 0,
    skippedStudies: 0,
    errors: [],
    detail: [],
  };

  for (const sample of cases) {
    const deidentified = `NIH-CXR-${sample.datasetPatientId}`;
    const entry = {
      datasetPatientId: sample.datasetPatientId,
      deidentifiedId: deidentified,
      patientCreated: false,
      scans: [],
    };

    try {
      let patient = (await store.entities.Patient.filter({ deidentified_id: deidentified }))[0] || null;
      if (!patient) {
        patient = await store.entities.Patient.create(patientPayload(sample.datasetPatientId, sample.scans[0]));
        summary.importedPatients += 1;
        entry.patientCreated = true;
      }

      for (const scan of sample.scans) {
        const scanId = Number(scan.scan_id);
        const studyUid = `NIHChestXR:${sample.datasetPatientId}:${scanId}`;
        const scanEntry = {
          sequence: scanId,
          labels: labelNames(scan.labels),
          status: "imported",
          fileName: null,
        };

        const existing = await store.entities.ImagingStudy.filter({ study_uid: studyUid });
        if (existing.length) {
          scanEntry.status = "skipped";
          summary.skippedStudies += 1;
          entry.scans.push(scanEntry);
          continue;
        }

        try {
          const imageUrl = scan.image?.src;
          if (!imageUrl) throw new Error("the dataset row carried no image reference");

          const image = await fetch(imageUrl, { signal: AbortSignal.timeout(20000) });
          if (!image.ok) throw new Error(`the dataset image answered ${image.status}`);
          const bytes = new Uint8Array(await image.arrayBuffer());
          // The dataset viewer often labels these bytes binary/octet-stream or
          // application/octet-stream. The signature decides the type; a generic
          // header is not stored and is not served.
          const type = sniffImageBytes(bytes);
          if (!type) throw new Error("the dataset image was not a JPEG, PNG, WebP or GIF");
          const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[type];
          const fileName = `nih-cxr14-${sample.datasetPatientId}-${scanId}.${extension}`;
          const file = new File([bytes], fileName, { type });
          const uploaded = await store.integrations.Core.UploadPrivateFile({ file });
          if (!uploaded?.file_uri) throw new Error("private storage returned no file reference");

          await store.entities.ImagingStudy.create({
            patient_id: patient.id,
            deidentified_id: deidentified,
            accession: `NIH-${sample.datasetPatientId}-${scanId}`,
            study_uid: studyUid,
            // The release documents no examination date; it stays empty rather
            // than being replaced by a plausible-looking value.
            study_date: "",
            modality: "X-ray",
            body_part: "Chest",
            technique: `Frontal chest radiograph · ${NIH_DATASET} (224×224 release image)`,
            slice_count: 1,
            series_count: 1,
            institution: "NIH Clinical Center — ChestX-ray14 (via Hugging Face)",
            status: "uploaded",
            source: NIH_SOURCE,
            render_mode: "unavailable",
            file_name: fileName,
            file_uri: uploaded.file_uri,
            file_size: file.size,
            dataset_name: NIH_DATASET,
            dataset_patient_id: String(sample.datasetPatientId),
            dataset_sequence: scanId,
            dataset_labels: labelNames(scan.labels),
            notes:
              `${NIH_DATASET} · patient_id ${sample.datasetPatientId} · scan_id ${scanId} (the dataset's own follow-up order). ` +
              "No examination date is published for this scan.",
          });

          scanEntry.fileName = fileName;
          summary.importedStudies += 1;
        } catch (error) {
          scanEntry.status = "failed";
          summary.errors.push(`Patient ${sample.datasetPatientId} scan ${scanId}: ${error?.message || "import failed"}`);
        }

        entry.scans.push(scanEntry);
      }
    } catch (error) {
      summary.errors.push(`Patient ${sample.datasetPatientId}: ${error?.message || "import failed"}`);
    }

    summary.detail.push(entry);
  }

  return summary;
}