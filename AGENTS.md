# AGENTS.md

## Project Context

RadLens AI is a public research workstation for chest imaging. It is a TanStack Start app (React 19, plain JavaScript — no TypeScript) that runs as a normal Node process. There is no platform login and no hosted backend. Keep changes focused, and preserve the conventions below.

## Key Files

- `src/routes/__root.jsx`: the HTML document (`<html>`, `<head>` via `HeadContent`, `<Scripts />`). There is no `index.html`.
- `src/routes/_app.jsx`: the workstation shell. Pages under `src/routes/_app/` are public.
- `src/routes/api/files.$id.js`: serves one stored image. It checks the id and the content type.
- `src/lib/server-fns.js`: server functions the pages call.
- `src/lib/store.server.js`: the JSON store (`data/store.json`) and uploaded bytes (`data/files/`). `createMemoryStore` in `src/lib/record-store.js` is the same API without disk, used by tests.
- `src/lib/env.server.js`: `secretGet(name)` reads `process.env`, with an `ONCOLENS_*` fallback applied in `inference.server.js`. Never put a secret in `import.meta.env.VITE_*`.
- `src/server.js`: production fetch handler. Nitro serves it with `npm start`.
- `vite.config.js`: `tanstackStart()`, `nitro()`, `react()`. Do not add a platform or Cloudflare plugin.
- `src/routeTree.gen.ts` is generated on every dev/build run — never edit or commit it.

## Server Security

- Every server function and every server route is a public HTTP endpoint. This demo has no accounts, so do not pretend a hidden button protects a write.
- Validate input with zod on server functions. Record names are an allow-list. Uploads are size-capped and accepted only when the bytes are JPEG, PNG or DICOM.
- The browser receives hostnames for optional viewers, never keys or full URLs that contain credentials.
- The DICOM iframe keeps `sandbox=""`.
- Do not log request headers or environment values.
- A route that opts into shared caching must render the same HTML for everyone.

## AI / inference

- With no `RADLENS_XRAY_URL`, an NIH ChestX-ray14 sample records the dataset's published labels (`reference_demo`) and leaves probabilities null. Any other study stops as `not_configured`. Do not invent scores.
- A configured model is called only from server code. It needs `RADLENS_PUBLIC_URL` (an http(s) origin) before the server will hand it an image URL.

## Working Notes

- `npm run dev` is the dev server. `npm run build` then `npm start` runs the production Node server (`PORT`, default 3000).
- `npm test` runs `node:test`. `npm run lint` is `eslint . --max-warnings 0`.
- Write JavaScript/JSX only — no `.ts`/`.tsx` files and no type annotations (the generated `src/routeTree.gen.ts` is the sole exception and is never hand-edited).
- Server and first client render must match: read `window`, `document` and browser storage only in effects and handlers.
- `data/` is local state. Do not commit it.
