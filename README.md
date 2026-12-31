# RadLens AI

**A public research workstation for chest imaging: import NIH ChestX-ray14 samples or your own de-identified scans, review them in a worklist viewer, run a fail-closed analysis pipeline, and save preliminary reports.**

**Live demo:** [https://radlens-ai.vercel.app](https://radlens-ai.vercel.app)

> **Research use only. RadLens AI is not a medical device.** Every output is either copied from a public dataset label or returned by an optional external model. Nothing here is a diagnosis, and nothing here is for clinical decision-making. There is no FDA clearance and no claim of HIPAA compliance. Do not upload real patient files.

![RadLens AI overview workbench showing the NIH ChestX-ray14 worklist, a sample chest X-ray, and a preliminary research report](docs/images/overview-workbench.webp)

## What it does

RadLens AI is a browser workstation for reviewing chest studies. The first visit can import a small set of public NIH ChestX-ray14 images. From there you can open a study, run analysis, compare two X-rays from the same patient, and export a structured report.

The public demo needs no account and no inference key. With no model URL configured, an NIH sample records that scan’s published dataset labels and leaves probabilities empty. Any other study stops as **not configured**. The server does not invent scores.

## Screenshots

These images were captured from the running workstation after importing public NIH ChestX-ray14 samples and running the built-in reference demo.

| Overview workbench | Study viewer and analysis pipeline |
| --- | --- |
| ![Overview workbench with NIH samples, a chest X-ray, and a report awaiting validation](docs/images/overview-workbench.webp) | ![Study page for NIH-CXR-8 showing the X-ray and the recorded analysis stages](docs/images/study-pipeline.webp) |

| X-ray comparison | NIH reference report |
| --- | --- |
| ![Comparison workspace with prior and current NIH chest X-rays side by side](docs/images/comparison-workspace.webp) | ![Saved report listing NIH ChestX-ray14 reference labels and the research-use disclaimer](docs/images/reference-report.webp) |

![Settings page showing unconfigured inference endpoints and the research limitations](docs/images/settings-status.webp)

## Features

- **Public workstation.** Overview, patients, imaging studies, analysis runs, comparison, saved reports, and settings. Opening the site does not ask anyone to sign in.
- **NIH ChestX-ray14 demo.** On first load, the server imports a small sample from the public Hugging Face release (`chehablab/NIHChestXR`): patients `NIH-CXR-1`, `NIH-CXR-3`, `NIH-CXR-5`, and `NIH-CXR-8`, two scans each. **Load Sample Patients** retries that import if the dataset viewer is rate-limited.
- **Worklist and viewer.** JPG and PNG studies render in the viewer with brightness and contrast controls. DICOM files are stored and served; the browser does not decode DICOM pixels. An optional DICOMweb or OHIF viewer, if configured, is framed with an empty `sandbox`.
- **Uploads.** Visitors can store a JPEG, PNG, or DICOM file up to 15 MB. The server checks the file bytes, not the browser MIME type.
- **Modality router.** Chest X-ray routes to classification. Chest CT routes to nodule detection. MRI is catalogued and has no model, so those runs stop with a clear error. PET/CT is stored and refused the same way.
- **Fail-closed analysis.** A configured model is called only from server code. Results are rejected if the service answers the wrong task or modality. Missing probabilities stay empty; they are not rewritten as `0.00`.
- **NIH reference demo.** With no `RADLENS_XRAY_URL`, analysis of an NIH sample stores the dataset’s own labels (`No Finding`, `Cardiomegaly`, and the other ChestX-ray14 names) and states that no probability was assigned.
- **Reports.** Each completed run drafts a preliminary report, grouped by patient. Reports can be marked validated in the demo and exported as PDF. Every report carries the research-use disclaimer.
- **Comparison.** Two chest X-rays from the same patient can be reviewed side by side. When a connected model has stored class scores, the workspace can show those scores. Reviewers can add manual measurements only after confirming them on the source image.
- **Optional pneumonia localization.** If a chest X-ray service is configured, the study page can request an opacity mask from that service’s `/localize` endpoint. Without a URL, the request stops as not configured.
- **Settings.** The page shows whether each integration is connected and prints hostnames only. Keys and full credentialed URLs stay on the server.

## Tech stack

| Layer | What this repo uses |
| --- | --- |
| App | [TanStack Start](https://tanstack.com/start), React 19, TanStack Router, TanStack Query |
| Language | JavaScript and JSX |
| Build and server | Vite, Nitro, Node.js (`npm start` runs `.output/server/index.mjs`) |
| UI | Tailwind CSS, Radix primitives, lucide icons, Recharts |
| Validation | Zod on server functions |
| Reports | jsPDF (and html2canvas as a dependency of that export path) |
| Storage | Local JSON records in `data/store.json` and image bytes in `data/files/` |
| Tests | Node.js `node:test` |
| Hosting | Public demo at [radlens-ai.vercel.app](https://radlens-ai.vercel.app) |

There is no hosted database and no sign-in. `data/` is created on first run and is gitignored.

## How it works

```
Browser  →  TanStack Start routes and server functions
                │
                ├─ JSON store + uploaded files (data/)
                ├─ NIH importer (Hugging Face dataset viewer)
                └─ Inference router (optional RADLENS_* URLs)
                         │
                         ├─ no URL + NIH X-ray  →  dataset reference labels
                         ├─ no URL + any other study  →  not_configured
                         └─ URL set  →  POST {endpoint}/infer
```

1. The workstation shell loads patients and studies from the local store. If no NIH samples are present, the server fetches a few rows from the public dataset viewer and stores the images.
2. A study is routed by modality before any model is called. Unsupported types stop with a reason.
3. For an NIH chest X-ray and no X-ray URL, the pipeline records the published labels, writes a report, and marks the run for review.
4. For a configured service, the server builds an absolute image URL from `RADLENS_PUBLIC_URL`, posts to `{endpoint}/infer`, and stores only a result that matches the routed task.
5. Reports, comparisons, and notifications are saved as records. The settings page never receives API keys.

Chest CT can use bundled reference annotations on demonstration cases when no CT URL is set. Custom uploads without a matching model URL stay fail-closed.

## Architecture

```
src/
  routes/                  one file per URL
    __root.jsx             HTML document + providers
    _app.jsx               workstation shell (no sign-in)
    _app/index.jsx         overview (worklist + viewer + comparison + report)
    _app/patients.*        patient records and patient detail
    _app/studies.*         study list and study detail
    _app/analysis.*        analysis runs
    _app/compare.jsx       two-examination comparison
    _app/reports.*         saved reports, grouped by patient
    _app/settings.jsx      inference configuration status (hostnames only)
    api/files.$id.js       serves a stored JPG, PNG or DICOM file
  components/              ui, layout, workbench, viewer, reports, comparison
  lib/
    server-fns.js          server functions the pages call
    store.server.js        JSON file store
    *.server.js            inference router, analysis pipeline, NIH import
    modalities.js          imaging task catalogue (client-safe, no secrets)
data/                      created on first run; gitignored
```

`src/routes/__root.jsx` is the HTML document. There is no `index.html`. `src/routeTree.gen.ts` is generated on every dev/build run.

### Data model

| Record | Holds |
| --- | --- |
| `Patient` | de-identified patient record (ID, age, sex, diagnosis, status) |
| `ImagingStudy` | one examination: modality, dates, source dataset, file reference, status |
| `AnalysisRun` | one inference run: stages, model, findings, uncertainty |
| `Lesion` | measured finding (diameter, volume, location) |
| `Comparison` | two examinations of a patient, score or measurement deltas |
| `Report` | generated report: findings, scores, impression, validation status |
| `PneumoniaLocalization` | stored segmentation mask metadata |
| `Notification` | in-app notifications |

## Run locally

Requirements: Node.js 22.12+.

The NIH reference demo needs no inference key.

```bash
npm ci
npm run dev
```

Open the printed local URL. The first visit imports the public NIH samples. If that import does not finish, use **Load Sample Patients**. Open a sample and run analysis with no `RADLENS_XRAY_URL` set. The report stores that scan’s public dataset labels and says they are reference annotations.

A JPG or PNG you upload yourself, with no inference URL set, stops as “not configured”.

```bash
npm run build
npm start
```

`npm start` serves the production build on port 3000 (`PORT` overrides it).

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Client assets plus a Node server in `.output/` |
| `npm start` | Run the production server |
| `npm run lint` | ESLint, warnings fail the command |
| `npm test` | `node:test` for the store, routing, NIH labels, and the demo pipeline |

## Environment variables

Server code reads `process.env`. Names are listed in `.env.example`. Put values in `.env` for `npm run dev` (Vite loads it) and export them in the shell before `npm start`. They are never bundled into the browser. The settings page shows hostnames only.

Every inference variable is optional. With nothing configured, NIH ChestX-ray14 samples still import, render, and record the dataset’s own labels. Other studies report that no model is connected.

Names are `RADLENS_*`. If that name is empty and the previous `ONCOLENS_*` variable is set, the server uses the old value.

- `RADLENS_XRAY_URL` / `RADLENS_XRAY_KEY` / `RADLENS_XRAY_MODEL` — chest X-ray classification service
- `RADLENS_CT_URL` / `RADLENS_CT_KEY` / `RADLENS_CT_MODEL` — chest CT nodule detection service
- `RADLENS_MRI_URL` / `RADLENS_MRI_KEY` / `RADLENS_MRI_MODEL` — reserved; no MRI model is registered
- `RADLENS_INFERENCE_URL` / `RADLENS_INFERENCE_KEY` / `RADLENS_INFERENCE_MODEL_NAME` — legacy single-endpoint install, used for chest CT only
- `RADLENS_DICOMWEB_URL`, `RADLENS_OHIF_URL` — optional viewer endpoints (settings shows the hostname only)
- `RADLENS_PUBLIC_URL` — absolute origin, needed so an external model can fetch a stored image
- `RADLENS_DATA_DIR` — store directory (default `./data`)
- `RADLENS_SKIP_SEED=1` — do not import NIH samples automatically

A configured model is called only from server code, and only after `RADLENS_PUBLIC_URL` is an `http(s)` origin.

## Project status

RadLens AI is a public research prototype and portfolio demo.

- The live site is [https://radlens-ai.vercel.app](https://radlens-ai.vercel.app).
- The NIH ChestX-ray14 path works without a model key.
- Chest X-ray and chest CT analysis against a real service require the matching `RADLENS_*_URL` values.
- MRI has no registered model.
- The workstation is unauthenticated. Anyone who can open a running server can see the records stored on that server.

This repository does not claim clinical accuracy, regulatory clearance, or benchmark scores.

## Credits

RadLens AI is Kelsey Martinez’s project. It began as a SacHacks hackathon project and was later moved to standalone Vercel hosting with Grok Build.

Sample images and labels come from the public NIH ChestX-ray14 dataset (CC0), imported through the Hugging Face release `chehablab/NIHChestXR`. The release publishes patient identifiers, age, sex, reference labels, and images. It does not publish examination dates, clinical reports, or diagnoses, and this app does not invent those fields.

No patient data, credentials, or secrets are committed here. Uploads live in `data/` on the machine running the server.
