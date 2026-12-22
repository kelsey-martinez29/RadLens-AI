# RadLens AI

A research workstation for chest imaging: it imports studies (public NIH ChestX-ray14 samples or your own uploads), runs them through a configured inference service or the built-in reference demo, stores findings and lesion measurements, builds preliminary reports, and compares two examinations of the same patient.

> **Research use only.** Every output in this app is model-generated or copied from a public dataset label. It is not a diagnosis and must not be used for clinical decision-making.

![RadLens AI comparison workspace showing prior and current sample chest X-rays side by side](docs/images/comparison-workspace.webp)

## Stack

- [TanStack Start](https://tanstack.com/start) — React 19, file-based routes, server functions, server-rendered
- Vite + Nitro — `npm run dev` for development, `npm run build` then `npm start` for the production Node server
- Tailwind CSS + shadcn/ui (Radix primitives, lucide icons)
- Local JSON store in `data/` (records) plus `data/files/` (uploaded and imported images). No account, no external database, no paid host.

The workstation is public. Opening the site does not ask anyone to sign in.

## Project structure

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
  components/              ui (shadcn), layout, workbench, viewer, reports, comparison
  lib/
    server-fns.js          server functions the pages call
    store.server.js        JSON file store
    *.server.js            inference router, analysis pipeline, NIH import
    modalities.js          imaging task catalogue (client-safe, no secrets)
data/                      created on first run; gitignored
```

## Run locally ($0, no inference key)

Requirements: Node.js 22.12+.

```bash
npm ci
npm run dev
```

Open the printed local URL. The first visit imports a few public NIH ChestX-ray14 images (no API key; the Hugging Face dataset viewer is rate-limited). If that import does not finish, use **Load Sample Patients**. Open a sample and run analysis with no `RADLENS_XRAY_URL` set. The report stores that scan's public dataset labels and says they are reference annotations. It does not invent probabilities. A JPG or PNG you upload yourself, with no inference URL set, stops as “not configured”.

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

Every inference variable is optional. With nothing configured, NIH ChestX-ray14 samples still import, render, and record the dataset's own labels. Other studies report that no model is connected. The server does not invent scores.

Names are `RADLENS_*`. If that name is empty and the previous `ONCOLENS_*` variable is set, the server uses the old value.

- `RADLENS_XRAY_URL` / `RADLENS_XRAY_KEY` / `RADLENS_XRAY_MODEL` — chest X-ray classification service
- `RADLENS_CT_URL` / `RADLENS_CT_KEY` / `RADLENS_CT_MODEL` — chest CT nodule detection service
- `RADLENS_MRI_URL` / `RADLENS_MRI_KEY` / `RADLENS_MRI_MODEL` — reserved, no MRI model registered
- `RADLENS_INFERENCE_URL` / `RADLENS_INFERENCE_KEY` / `RADLENS_INFERENCE_MODEL_NAME` — legacy single-endpoint install, used for chest CT only
- `RADLENS_DICOMWEB_URL`, `RADLENS_OHIF_URL` — optional viewer endpoints (settings shows the hostname only)
- `RADLENS_PUBLIC_URL` — absolute origin, only needed so an external model can fetch a stored image
- `RADLENS_DATA_DIR` — store directory (default `./data`)
- `RADLENS_SKIP_SEED=1` — do not import NIH samples automatically

## Data model

| Record | Holds |
| --- | --- |
| `Patient` | de-identified patient record (ID, age, sex, diagnosis, status) |
| `ImagingStudy` | one examination: modality, dates, source dataset, file reference, status |
| `AnalysisRun` | one inference run: stages, model, findings, uncertainty |
| `Lesion` | measured finding (diameter, volume, location) |
| `Comparison` | two examinations of a patient, score/measurement deltas |
| `Report` | generated report: findings, scores, impression, validation status |
| `PneumoniaLocalization` | stored segmentation mask metadata |
| `Notification` | in-app notifications |

## Notes

- No patient data, credentials or secrets are committed to this repository. Sample patients come from the public NIH ChestX-ray14 dataset (CC0, via the Hugging Face release). Uploads live in `data/` on the machine running the server and are visible to anyone who can open that server — this demo is not a place for real patient files.
- `src/routeTree.gen.ts` is generated by the router plugin on every dev/build run — never edit it.
- `src/routes/__root.jsx` is the HTML document; there is no `index.html`.
- DICOM is stored and not decoded in the browser. A connected DICOMweb viewer, if you set one, is framed with an empty `sandbox`.
