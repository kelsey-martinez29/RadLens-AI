# RadLens AI

A research workstation for chest imaging: it imports studies (public NIH ChestX-ray14 samples or your own uploads), runs them through a configured inference service, stores findings and lesion measurements, builds preliminary reports, and compares two examinations of the same patient.

> **Research use only.** Every output in this app is model-generated and preliminary. It is not a diagnosis and must not be used for clinical decision-making.

![RadLens AI comparison workspace showing prior and current sample chest X-rays side by side](docs/images/comparison-workspace.webp)

## Stack

- [TanStack Start](https://tanstack.com/start) — React 19, file-based routes, server functions and server routes, server-rendered
- Vite + Tailwind CSS + shadcn/ui (Radix primitives, lucide icons)
- Base44 platform backend — entities, authentication, private file storage, secrets
- Runs on Cloudflare Workers (`nodejs_compat`), built through the Cloudflare Vite plugin

## Project structure

```
src/
  routes/                  one file per URL
    __root.jsx             HTML document + providers
    _authed.jsx            sign-in gate for everything below
    _authed/index.jsx      workstation overview (worklist + viewer + comparison + report)
    _authed/patients.*     patient records and patient detail
    _authed/studies.*      study list and study detail
    _authed/analysis.*     analysis runs
    _authed/compare.jsx    two-examination comparison
    _authed/reports.*      saved reports, grouped by patient
    _authed/settings.jsx   inference configuration status
    login / register / forgot-password / reset-password / mfa
  components/              ui (shadcn), layout, workbench, viewer, reports, comparison, auth, …
  lib/
    server-fns.js          all server functions (analysis, comparison, localization, imports)
    *.server.js            server-only modules: inference router, analysis pipeline, compare logic
    modalities.js          imaging task catalogue (client-safe, no secrets)
    AuthContext.jsx        client auth state
base44/
  entities/*.jsonc         database schemas + row-level access rules
  config.jsonc             app configuration
```

## Run locally ($0, no inference key)

Requirements: Node.js 20+, and the Base44 CLI. Auth, records, and private files come from the linked Base44 app. No chest-model API key is required for the NIH walkthrough.

```bash
npm ci
base44 login     # once per machine
base44 link      # once per clone — connects this folder to the Base44 app
base44 dev       # local app + backend together
```

Then sign in, open the workstation, and use **Load NIH samples**. That imports a few public NIH ChestX-ray14 images (no API key; the Hugging Face dataset viewer is rate-limited). Open a sample and run analysis with no `RADLENS_XRAY_URL` set. The report stores that scan's public dataset labels and says they are reference annotations. It does not invent probabilities. A file you upload yourself, with no inference URL set, stops as “not configured”.

Without the Base44 CLI, `npm run dev` starts the Vite dev server only; the platform backend (database, auth, storage) is then unavailable.

`npm run build` without `VITE_BASE44_APP_ID` still emits `dist/client` and `dist/server`, and prints a warning that the bundle does not know its app id. API calls from that bundle fail. `base44 dev` and `base44 build` inject the id from the linked app.

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | `dist/client` (assets) + `dist/server` (the Worker) |
| `npm run preview` | Preview the production build |
| `npm run lint` | ESLint |
| `npm test` | `node:test` for routing, result normalization, NIH labels, and the demo pipeline |
| `base44 deploy` | Deploy / publish from the CLI |

## Environment variables

Server code reads secrets with `import { secrets } from "base44:runtime"` → `secrets.get("NAME")`; they are never bundled into the browser. Locally, set them through the Base44 CLI (or `.dev.vars` for the Cloudflare runtime) — see `.env.example` for the full list of names.

Every inference variable is optional. With nothing configured, NIH ChestX-ray14 samples still import, render, and record the dataset's own labels. Other studies report that no model is connected. The server does not invent scores.

Names are `RADLENS_*`. If that name is empty and the previous `ONCOLENS_*` secret is set, the server uses the old value.

- `RADLENS_XRAY_URL` / `RADLENS_XRAY_KEY` / `RADLENS_XRAY_MODEL` — chest X-ray classification service
- `RADLENS_CT_URL` / `RADLENS_CT_KEY` / `RADLENS_CT_MODEL` — chest CT nodule detection service
- `RADLENS_MRI_URL` / `RADLENS_MRI_KEY` / `RADLENS_MRI_MODEL` — reserved, no MRI model registered
- `RADLENS_INFERENCE_URL` / `RADLENS_INFERENCE_KEY` / `RADLENS_INFERENCE_MODEL_NAME` — legacy single-endpoint install, used for chest CT only
- `RADLENS_DICOMWEB_URL`, `RADLENS_OHIF_URL` — optional DICOMweb / OHIF viewer endpoints (settings shows the hostname only)

## Data model

| Entity | Holds |
| --- | --- |
| `Patient` | de-identified patient record (ID, age, sex, diagnosis, status) |
| `ImagingStudy` | one examination: modality, dates, source dataset, file reference, status |
| `AnalysisRun` | one inference run: stages, model, findings, uncertainty |
| `Lesion` | measured finding (diameter, volume, location) |
| `Comparison` | two examinations of a patient, score/measurement deltas |
| `Report` | generated report: findings, scores, impression, validation status |
| `PneumoniaLocalization` | stored segmentation mask metadata |
| `Notification` | per-user in-app notifications |

Access rules live in each `base44/entities/*.jsonc` file.

## Notes

- No patient data, credentials or secrets are committed to this repository. Sample patients come from the public NIH ChestX-ray14 dataset; uploads are stored privately and served through short-lived signed URLs.
- `src/routeTree.gen.ts` is generated by the router plugin on every dev/build run — never edit it.
- `src/routes/__root.jsx` is the HTML document; there is no `index.html`.
