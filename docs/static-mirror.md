# Static GitHub Pages mirror (`gh-pages` branch)

**Live mirror:** https://aryaray05.github.io/briefready/
**Branch:** https://github.com/aryaray05/briefready/tree/gh-pages (built output only)

## Why it exists

The full app has one server route, `POST /api/analyze`, which runs the rules engine and the optional Gemini adapter. GitHub Pages only serves static files, so the mirror is a static export of the same app in which **the identical `analyzeRequest()` function from `lib/analyzer.ts` — rules engine and Evidence Guard — runs locally in the browser**. No request leaves the page. The mirror is rules-only and says so in its fallback banner.

This gives the submission a permanent HTTPS link that does not depend on the build machine staying awake. The full Node build (with the real API route and rate limit) is still in `main` and is also exposed through a temporary HTTPS tunnel for the API contract tests. Browser-only saving (`localStorage`), the confirm-before-replace dialog and the WhatsApp/email share links are client-side and work identically on the mirror.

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
3. **`components/briefready-app.tsx`** — the file imports `analyzeRequest` from `@/lib/analyzer`, and inside `runAnalyze` the `fetch('/api/analyze', …)` block is replaced by a direct local call:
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
   Input validation, the in-flight guard, error handling, the edited-review confirmation in `handleAnalyze`, workspace reset and browser persistence are unchanged. Because the whole engine is bundled client-side, the mirror is a slightly larger JavaScript download than the server build.

## How it was built

1. Copy `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.mjs`, `next-env.d.ts`, `app/`, `components/` and `lib/` from `main` into a scratch folder (`C:\Users\rayar\briefready-static-src`); reuse `node_modules` from the main checkout via a junction.
2. Delete `app/api/`, write the static `next.config.ts`, add the `analyzeRequest` import and patch `runAnalyze` as above.
3. Run `npx next build --webpack` (Turbopack refused the junctioned `node_modules`; webpack builds cleanly). Output is written to `out/`.
4. Mirror `out/*` into the `gh-pages` output repository (`C:\Users\rayar\briefready-gh-pages`), keep an empty `.nojekyll` file, commit, and force-push to the `gh-pages` branch of `aryaray05/briefready`. Only the build branch is force-pushed; `main` history is never rewritten.
5. In the repository settings, **Pages → Source** is the `gh-pages` branch, `/` root. GitHub builds the site; `https://aryaray05.github.io/briefready/` returns 200.

The E2E tests on `main` use `page.goto('./')`, so the same specs run against both `/` (localhost / tunnel) and `/briefready/` (Pages) when `E2E_BASE_URL` is set.

## Verification (31 Dec 2026)

Against `https://aryaray05.github.io/briefready/` in fresh browser contexts:

| Test | Result |
| --- | --- |
| Core workflow: paste → inspect → draft+Confirm → edit → deliverables checklist → questions → WhatsApp/email share → copy → edit request → confirmed new request | pass |
| Hedged request: nothing hedged is ever shown as Confirmed | pass |
| Verdict: Not ready to quote turns Ready to quote once all five quote fields are Confirmed | pass |
| Mobile 390 px: brief first, request collapsed and opened by a quote tap, share links, no horizontal overflow | pass |
| Persistence ×5: request text restored, edited review restored, New request confirm + clear storage, re-analyze confirm, privacy wording | pass |
| Share links: top three current questions on WhatsApp and email, updating after edits/removals | pass |
| **Total** | **10 / 10 pass, 32.3 s** |

Reproduce:

```bash
E2E_BASE_URL=https://aryaray05.github.io/briefready/ \
  npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts --grep-invert "API contract"
```

The API contract test (`POST /api/analyze`) is excluded on the mirror because there is no server route there; it runs against the local production build and the tunnel link. The rate-limit burst spec skips itself whenever `E2E_BASE_URL` is set (it runs against the local server).
