# Static GitHub Pages mirror (`gh-pages` branch)

**Live mirror:** https://aryaray05.github.io/briefready/
**Branch:** https://github.com/aryaray05/briefready/tree/gh-pages (built output only)

## Why it exists

The full app has one server route, `POST /api/analyze`, which runs the rules engine and the optional Gemini adapter. GitHub Pages only serves static files, so the mirror is a static export of the same app in which **the identical `analyzeRequest()` function from `lib/analyzer.ts` — rules engine and Evidence Guard — runs locally in the browser**. No request leaves the page. The mirror is rules-only and says so in its fallback banner.

This gives the submission a permanent HTTPS link that does not depend on the build machine staying awake. The full Node build (with the real API route) is still in `main` and is also exposed through a temporary HTTPS tunnel for the API contract tests.

## Complete list of differences from `main`

Everything else — components, `lib/`, styles, dependencies — is copied unchanged.

1. **`next.config.ts`** — static export under a sub-path:
   ```ts
   const nextConfig: NextConfig = {
     reactStrictMode: true,
     poweredByHeader: false,
     output: 'export',
     basePath: '/briefready',
     images: { unoptimized: true },
   };
   ```
2. **`app/api/`** — not included (a static export cannot contain route handlers).
3. **`components/briefready-app.tsx`** — inside `handleAnalyze`, the `fetch('/api/analyze', …)` call is replaced by a direct local call:
   ```ts
   const analysis = analyzeRequest(trimmed, {
     aiItems: [],
     engine: 'rules-only',
     model: null,
     fallbackReason:
       'This is the static GitHub Pages mirror of BriefReady, so the server-side AI quote extraction is not connected here. Rules-only mode handled this request — vague terms, dates and all nine fields are still checked in code, and every line below shows its source.',
     startedAt: Date.now(),
   });
   ```
   Input validation, state setup, workspace reset and error handling are unchanged. Because the whole engine is bundled client-side, the mirror is a slightly larger JavaScript download than the server build.

## How it was built

1. Copy `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.mjs`, `next-env.d.ts`, `app/`, `components/` and `lib/` from `main` into a scratch folder; reuse `node_modules` from the main checkout.
2. Delete `app/api/`, write the static `next.config.ts`, and patch `handleAnalyze` as above.
3. Run `npx next build --webpack` (Turbopack refused a junctioned `node_modules`; webpack built cleanly). Output is written to `out/`.
4. Copy `out/*` into a fresh git repository, add an empty `.nojekyll` file, commit, and force-push it to the `gh-pages` branch of `aryaray05/briefready`.
5. In the repository settings, set **Pages → Source** to the `gh-pages` branch, `/` root. GitHub built the site; `https://aryaray05.github.io/briefready/` returned 200.

The E2E tests on `main` use `page.goto('./')`, so the same specs run against both `/` (localhost / tunnel) and `/briefready/` (Pages) when `E2E_BASE_URL` is set.

## Verification (30 Dec 2026)

Against `https://aryaray05.github.io/briefready/` in fresh browser contexts:

| Test | Result |
| --- | --- |
| Core workflow: paste → inspect → override → edit → checklist → questions → copy → edit request → new request | pass |
| Hedged request: nothing hedged is ever shown as Confirmed | pass |
| Mobile 390 px: no horizontal overflow, highlight, copy, checklist edit | pass |
| **Total** | **3/3 pass, 11.8 s** |

Reproduce:

```bash
E2E_BASE_URL=https://aryaray05.github.io/briefready/ \
  npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts --grep-invert "API contract"
```

The API contract test (`POST /api/analyze`) is skipped on the mirror because there is no server route there; it runs against the local production build and the tunnel link.
