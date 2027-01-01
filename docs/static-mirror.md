# Static GitHub Pages mirror (`gh-pages` branch)

**Live mirror:** https://aryaray05.github.io/briefready/
**Branch:** https://github.com/aryaray05/briefready/tree/gh-pages (built output only)

## How analysis works

The app uses one browser helper: `analyze()` in `lib/client-analysis.ts`. In a normal Node build it posts the request to `/api/analyze`. When the static build flag is set, it runs `analyzeRequest()` in the browser and shows one short rules-only note. The same helper is the entry point for client-side features that need analysis, so the static mirror and server build share the same deterministic rules and Evidence Guard.

The rules engine remains authoritative in either build. The static mirror has no API route and no network request is needed to analyze a brief. It still uses browser storage and the same responsive review workspace.

Round 3 follows the same boundary. The Client Clarification Loop and Scope Guard use `analyze()` for client replies and follow-ups. Named source text is analyzed locally; PDF.js and Mammoth are dynamically loaded only when the user uploads a matching PDF or DOCX. Source extraction, WhatsApp filtering, source locations, conflicts, version snapshots and follow-up review do not need a server or database. Scanned PDFs without selectable text are not OCR'd.

## Build the mirror

From this repository, run:

```bash
npm ci
npm run build:static
```

`scripts/build-static.mjs` creates a temporary source copy, omits `app/api/` because Next.js static export cannot include route handlers, sets `BRIEFREADY_STATIC_ANALYZER=true`, and runs the normal Next.js export. The source tree is not patched. The generated Pages files are written to `out/`; the checked-in API route remains available to regular Node builds. No dependency is added for this process.

To build the server version, run `npm run build`. The static flag is unset, so `analyze()` calls the API route.

The Pages build uses `basePath: '/briefready'` and unoptimized images, selected by the same static build flag. The E2E suite can run against either root or `/briefready/` by setting `E2E_BASE_URL`.

## Browser checks

For a local production build, first run `npm run build && npm run start`, then in another terminal run `npm run test:e2e`. To check the live Pages mirror:

```bash
E2E_BASE_URL=https://aryaray05.github.io/briefready/ npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/multi-source.spec.ts tests/e2e/persistence-scope-guard.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts --grep-invert "API contract"
```

The API contract and rate-limit tests belong to the server build; the static mirror does not expose those routes. The current public Pages URL still serves the prior published build. Run the checks above after publishing the `round3` static output to verify the public copy.
