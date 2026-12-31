# We Code Coders — Round 2: The Build

**Project:** BriefReady — turn a vague client request into an evidence-backed brief, deliverables checklist and ranked client questions before you quote or start work.
**Team:** TechVanta — Arya Ray (AI Systems & Product Lead), Soumili Dey (Frontend & Backend Lead)
**Submitted:** 31 December 2026

Copy-paste answers for the Round 2 submission form are below. Every number and claim here was measured on 31 Dec 2026; targets are labelled as targets.

---

## 1. Public links

| Item | Link |
| --- | --- |
| **Live app (stable, no sign-in)** | **https://aryaray05.github.io/briefready/** |
| **Live full-stack server (temporary HTTPS tunnel, no sign-in)** | https://ohwgg2-ip-152-58-138-236-free.tunnelmole.net |
| **Public repository** | https://github.com/aryaray05/briefready |
| **Round 2 project report (PDF, repo)** | https://github.com/aryaray05/briefready/blob/main/docs/BriefReady-Round2-Project-Report.pdf |
| **Round 2 project report (PDF, direct)** | https://raw.githubusercontent.com/aryaray05/briefready/main/docs/BriefReady-Round2-Project-Report.pdf |

**Two links, same product:**

- **GitHub Pages** is the permanent, no-sign-in mirror. It is a static export of the same app; the identical rules engine and Evidence Guard run locally in the browser. It is rules-only and no request leaves the page. Browser-only saving (`localStorage`), share links and confirm-before-replace work there too.
- **Tunnelmole** is a Node production build of the repository served from the project machine over a temporary public HTTPS tunnel. It exposes `POST /api/analyze` and `GET /api/health`, and is the link the API contract test ran against. It runs rules-only because no Gemini key was available in the build environment. **It stops working if the tunnel process or machine stops.**

Both links were opened in fresh browser contexts (no cookies, no sign-in) and tested with Playwright on 31 Dec 2026. If either link is down, `npm install && npm run build && npm run start` runs the full app at `http://localhost:3000` with no environment variables.

---

## 2. What we built (working end-to-end, not a prototype deck)

BriefReady is a working web app. Paste a client message (10–8,000 characters), press **Draft my brief**, and the app runs the whole workflow **Paste → Inspect → Confirm → Edit → Ask** with no sign-in, no walkthrough and no server-side storage.

- **Quote-readiness verdict at the top** — **Ready to quote** only when Deliverable, Pages & scope, Features, Deadline and Budget are all **Confirmed**; otherwise **Not ready to quote** with the names of the open fields. A compact one-line engine note sits below it.
- **Draft brief with nine fields** — Deliverable, Pages & scope, Features, Content & assets, Design direction, Deadline, Budget, Definition of done, Audience & goal. Fields are grouped under **Confirmed requirements**, **Unclear wording** and **Decisions still missing**. Each compact row shows label, value and state and expands to the plain-language reason, evidence cards with quote and full in-context sentence, label buttons and value editor.
- **Three honest labels** — `Confirmed`, `Unclear`, `Missing`. Unresolved fields read **To be confirmed**; nothing is guessed. A deadline is only Confirmed with a real calendar date (urgency words and past dates are not dates; conflicting dates make it Unclear), and a budget only with an actual currency amount tied to budget wording (conflicting budgets make it Unclear; bare numbers without a budget cue are not treated as budgets).
- **Draft + Confirm editing** — on an Unclear or Missing row, type the agreed fact and press **Confirm**. The text stays a draft until then, so nothing becomes Confirmed per keystroke, and changing a label never erases what you typed. Override any label, edit any value, reset a field to analysis; changed fields are marked **Edited by you** and counted separately.
- **Evidence Guard** — every quote shown is an exact span of the original request; clicking it highlights the source sentence in the read-only source panel.
- **Flagged vague wording** — hedges (including Hindi hedges such as *shayad*, *lagbhag*, *thoda*), vague terms (`modern`, `simple and premium`, `premium`, `clean`), reference examples (`something like X`) and date-free urgency (`ASAP`) are highlighted in the source, with a legend and clickable chips.
- **Deliverables checklist** — one row per product, page, feature or asset named in the brief (commas and `+` split lists); unclear items are marked **(to confirm)**, and budget, deadline, audience and sign-off are not rows. An empty brief asks “Confirm what is being delivered”. Tick items off with a progress bar, edit inline, add custom rows; brief edits flow through unless a line was customised.
- **Ranked client questions** — ordered by impact with High / Medium / Low badges; the top three are marked **Ask first**. Questions stay in step with the brief: resolving a field removes its automatic question, reopening brings it back, your removals stay removed and custom questions are kept. **Send on WhatsApp** (`https://wa.me/?text=…`) and **Send email** (`mailto:…`) share a short greeting plus the top three current questions, URL-encoded — and update as you edit or remove questions.
- **Clean client-sendable Copy brief** — one line per field (`Label: value`), the client's quote for confirmed and unclear items, then the original request quoted; no internal reasons, scores or rule counts. **Copy full pack** adds the deliverables checklist and client questions; checklist and questions can also be copied separately.
- **Saved only in this browser** — the request and review are saved in `localStorage` and restored after a reload. **New request** and re-analysing an edited review ask before replacing edits (accessible dialog: Cancel focused, Escape closes, Tab trapped, focus restored). The landing screen says “saved only in this browser” and keeps the note that text is sent to the server and, when configured, to Google's Gemini API for quote extraction only. Nothing auto-sends.
- **Responsive and keyboard-accessible** — works at 390 px with no horizontal overflow; on phones the brief comes first and the original request is collapsed above it, opening when a quote is tapped. Tablist supports arrow / Home / End keys; skip link, labelled controls, live regions, visible focus rings, reduced-motion support.
- **Four one-click example requests**, including a deliberately hedged one.

**Out of scope by design (as in Round 1):** accounts, file uploads, payments, CRM/email integrations, auto-sending messages and server-side history.

---

## 3. Technology and implementation details

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router), React 19.3.1, TypeScript 7.1.2 |
| Styling | Tailwind CSS v4.3.5 (CSS-first `@theme` tokens), `class-variance-authority`, `tailwind-merge`, `clsx`; small in-repo accessible components instead of a component-library CLI |
| Validation | Zod 4.6.7 |
| AI (optional) | Gemini REST `generateContent` with a JSON-only structured prompt; default model `gemini-3.5-flash-lite`, no `temperature`; no SDK dependency; 16 s timeout |
| Persistence | Browser `localStorage` only (`briefready.review.v1`); nothing stored on the server |
| Icons | lucide-react 1.97.0 |
| Tests | Vitest 5.1.2, Playwright 1.66.1 (system Chrome) |

**Architecture**

```
Browser (Next.js App Router client)
  ├─ localStorage (lib/storage.ts): request + review saved only in this browser, restored after mount
  └─ POST /api/analyze  { text }
        ├─ Zod validation (10..8000 chars) → 400 JSON on invalid input (not counted)
        ├─ rate limit (lib/rate-limit.ts): 20 analyses / minute / IP → 429 JSON + Retry-After
        ├─ optional Gemini quote extraction (16 s timeout; default gemini-3.5-flash-lite; skipped without a key)
        │     returns only [{ field, quote }]; state/value never trusted or used
        ├─ rules engine (lib/analyzer.ts): field patterns, dates, currency, hedges, vague terms
        ├─ Evidence Guard (lib/analyzer.ts): exact-span check → sentence check → code-decided state
        └─ ranked questions → JSON (Cache-Control: no-store)
  └─ workspace state (lib/workspace.ts): draft + Confirm editing, verdict, grouped brief, deliverables
        checklist, synced questions, WhatsApp/email share links, copy exporters
```

**Trust model — “The model suggests. Our code decides.”**

1. The optional Gemini layer may only return `{ field, quote }` pairs. Any quote that is not an exact span of the original request is dropped and counted; any extra fields (a state, a value) are ignored.
2. Code expands the quote to the whole sentence and checks it for hedges (English and Hindi), vague wording, reference examples (“something like X”), negation and missing specifics.
3. State is decided in code: no evidence → Missing (never guessed); hedged / vague / negated / under-specified / reference-example evidence → Unclear; clean, specific, verbatim evidence → Confirmed. Deadlines need a real calendar date; budgets need a real currency amount tied to budget wording.
4. Deterministic rules always run underneath, so nothing is lost if the model is unavailable or omits a field.
5. Without a key, or if the call fails or times out, a visible **Rules-only fallback** line explains why.
6. The user can override anything; overrides are marked **Edited by you** and exported that way.

**Repository layout**

- `app/api/analyze/route.ts`, `app/api/health/route.ts` — API routes
- `lib/analyzer.ts`, `lib/gemini.ts`, `lib/patterns.ts`, `lib/values.ts`, `lib/workspace.ts`, `lib/storage.ts`, `lib/rate-limit.ts` — engine, optional model adapter, workspace/export/share logic, browser persistence, rate limiter
- `components/briefready-app.tsx`, `review-workspace.tsx`, `brief-tab.tsx`, `checklist-tab.tsx`, `questions-tab.tsx`, `paste-screen.tsx`, `source-panel.tsx`, `ui/confirm-dialog.tsx` — UI
- `tests/analyzer.test.ts`, `tests/analyzer-evidence.test.ts`, `tests/workspace.test.ts`, `tests/storage.test.ts`, `tests/gemini.test.ts`, `tests/rate-limit.test.ts`, `tests/labelled-requests.ts`, `tests/e2e/*.spec.ts`, `reports/evaluation.json` — verification
- `docs/static-mirror.md` — exactly how the permanent GitHub Pages mirror was built and what differs
- `docs/BriefReady-Round2-Project-Report.pdf` — 14-slide project report

**Static mirror:** the `gh-pages` branch is a static export of the same source (`output: 'export'`, `basePath: '/briefready'`). The only code difference is that `runAnalyze` calls the same `analyzeRequest()` in-browser instead of `POST /api/analyze`, and shows a banner explaining that AI extraction is not connected. Full details in [`docs/static-mirror.md`](static-mirror.md).

**Security and abuse guard:** `GEMINI_API_KEY` is read only on the server (`lib/gemini.ts`, used by the API route), sent in the `x-goog-api-key` header, and never exposed through a `NEXT_PUBLIC_` variable. `POST /api/analyze` allows 20 valid analyses per minute per IP with an in-memory fixed window; the 21st returns HTTP 429 with a friendly message and `Retry-After`. Invalid requests are rejected by Zod before counting.

---

## 4. Real test results (measured 31 December 2026)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | **pass** |
| `next build` | **pass** (`/` static, `/api/analyze` + `/api/health` dynamic) |
| Vitest (`npm test`) | **99 / 99 tests pass** in 6 files: analyzer 10, evidence oracle 28, workspace 35, storage 12, Gemini adapter 7, rate limiter 7 |
| Labelled evaluation set, 10 requests × 9 fields | **44 / 44 expected gaps turned into ranked questions (100%)**; **top-3 question order matches expectations for 10 / 10** |
| Playwright browser E2E — local production build | **13 / 13 pass** (12 functional + 1 screenshot capture), 44.4 s |
| Playwright browser E2E — full-stack server over the public HTTPS tunnel, fresh browser contexts | **11 / 11 functional tests pass** (core workflow, hedged request, verdict, API contract, mobile 390 px, 5 persistence tests, share links), 1.3 min |
| Playwright browser E2E — GitHub Pages mirror, fresh browser contexts | **10 / 10 functional tests pass** (core workflow, hedged request, verdict, mobile 390 px, 5 persistence tests, share links; API contract skipped — no server route), 32.3 s |

What the tests cover: Evidence Guard oracle (exact spans, no hedged/vague/unsupported field ever Confirmed), deadline and budget evidence rules (cues, real dates, past dates, conflicts, money formats, Hindi hedges, injectable `now`), model distrust (fabricated quote dropped, model-proposed state ignored, hedged quote → Unclear, adapter defaults and header-only key, no temperature), the 10-request labelled dataset, workspace logic (question sync, draft + Confirm, grouped brief, clean copy, deliverables checklist, verdict, share URLs), storage round-trip/tamper rejection/edited-review detection, the full browser workflow including clipboard contents, persistence and confirm-before-replace, rate limiting, API contract (400s for short/long/wrong-type/malformed bodies, `no-store`, verbatim evidence), share links for the top three current questions, and mobile 390 px overflow checks.

**Reproduce**

```bash
npm install
npm run lint          # tsc --noEmit
npm test              # Vitest, 99 tests in 6 files
npm run build
npm run test:e2e      # Playwright against the local production build (needs Chrome): 13 tests

# against the live full-stack server
E2E_BASE_URL=https://ohwgg2-ip-152-58-138-236-free.tunnelmole.net npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts

# against the static mirror (skip the API contract test — no server route there)
E2E_BASE_URL=https://aryaray05.github.io/briefready/ npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts --grep-invert "API contract"
```

---

## 5. Changes from the Round 1 plan (honest)

**Stayed the same:** Next.js + TypeScript + Tailwind; optional Gemini structured quote extraction; deterministic rules fallback; nine fields; Confirmed / Unclear / Missing with source quotes; unresolved = “To be confirmed”; read-only source mirror; Evidence Guard; ranked questions; editable checklist and questions; copy hand-off; no sign-in, no database, no server-side storage; out-of-scope list unchanged.

**Changed or adapted:**

- **UI components:** small in-repo accessible Tailwind primitives with `cva` instead of generating shadcn/ui components via CLI — fewer dependencies and full control of theme and keyboard behaviour.
- **Gemini adapter:** direct REST call with a strict JSON-only prompt, 16 s timeout and friendly fallback reasons, instead of an SDK dependency. Default model is `gemini-3.5-flash-lite`; the `temperature` parameter was removed; `/api/analyze` is rate-limited to 20 valid analyses per minute per IP.
- **Two small additions:** an “Edit request” mode that keeps your current review while you reword, and custom deliverables / questions.
- **Hosting:** the plan named Vercel-style server deployment. No managed-hosting account was available in the build environment, so we shipped **two public paths**: a permanent GitHub Pages static mirror (rules engine in-browser) and a temporary HTTPS tunnel to the full Node production build. The repository is server-ready and runs locally with two commands.
- **Browser-only saving:** the request and review are saved in this browser (`localStorage`) so a reload keeps them; nothing is stored on the server. This is why the privacy wording changed from “nothing stored” to “saved only in this browser”.
- **AI path not live-tested:** no Gemini API key was available. Both public links run the rules-only fallback and say so; the Gemini verification path is covered by mocked unit tests only.
- **Round 2 review fixes (31 Dec 2026):** deadline and budget evidence rules (cues, real calendar dates, past-date rejection, conflicts, money guard); money forms, product words, festival dates, “something like X” and Hindi hedges; client questions stay in step with field edits; Unclear/Missing fields use a draft input + Confirm and label changes keep typed text; grouped brief with a clean client-sendable Copy brief and full hand-off pack; Deliverables checklist rebuilt as one row per deliverable; quote-readiness verdict at the top, compact expandable field rows, one-line rules-only box, and a phone layout with the brief first and the original request collapsed; request and review saved only in this browser with confirm-before-replace; WhatsApp and email share links for the top three current questions; default model `gemini-3.5-flash-lite`, no temperature, and a 20-per-minute-per-IP API limit with the key kept server-side.

---

## 6. Three major improvements planned for Round 3

These are new product capabilities, not cosmetic changes. Each has an explicit success measure.

1. **Client Clarification Loop — from ranked questions to confirmed answers.**
   Turn the question list into a shareable, no-sign-in client review link. (Sharing the top three questions on WhatsApp and by email ships today; this is the next step — the client answers directly and replies come back as structured data.) The client answers the ranked questions (or edits a field); each reply comes back as a new quoted source, Evidence Guard re-checks it, and a field only moves to Confirmed when the reply is specific (real date, real budget). History and an audit trail of client vs freelancer edits are stored only when the freelancer opts in.
   *Why it matters:* closes the gap between finding questions and resolving them, without copy-paste back-and-forth.
   *Success measure:* on 10 seeded reviews, ≥80% of shared reviews receive at least one resolved gap, and no vague client reply is ever promoted to Confirmed.

2. **Multi-source ingestion with conflict detection.**
   Accept an email thread, chat export, PDF/DOCX proposal or statement of work alongside the original request. Every fact keeps its document, page/paragraph and verbatim quote. When two sources disagree (e.g. $4,500 in an email vs $6,000 in call notes), the field becomes **Unclear — conflicting sources** and a question quotes both sides instead of silently picking one.
   *Why it matters:* real requirements are scattered across messages, and contradictions are where bad quotes start.
   *Success measure:* detect every planted conflict across a 10-document labelled set, with every quote traceable to its source location.

3. **Scope Guard — change-order checks against the confirmed brief.**
   After a brief is confirmed, paste any follow-up client message. BriefReady diffs it against the confirmed baseline, shows what is new, changed or contradictory, flags impact on budget, deadline and features, and drafts a change-order question or an updated brief version for approval.
   *Why it matters:* scope creep is the expensive failure after sign-off; every follow-up becomes a check against what was agreed.
   *Success measure:* on 15 simulated follow-ups, catch every planted scope change, flag every budget/deadline conflict, and produce zero false “no change” results on changed scope.

---

## 7. AI tools, sources and originality

- **AI coding assistant:** the app, tests, docs and report were built during the hackathon window with an AI coding assistant (OpenCode) and run, tested and reviewed by the team.
- **Runtime AI:** the product itself makes an optional Gemini call for quote suggestions only. The model never sets a state or value — code verifies every quote and decides. Live deployments currently have no key and run rules-only.
- **Original work:** no copied hackathon code, slide template or external UI kit. Open-source dependencies are listed in `package.json` and `package-lock.json`. The concept, trust model and palette come from the team's own submitted Round 1 deck.
- **Data:** the 10 labelled evaluation requests and all example prompts were written by the team; no real client data is included or stored.
- **Reused rationale:** PMI (2018) *Pulse of the Profession* and Githens (2000) *PM Network* are cited as they were in the submitted Round 1 deck; no new research was invented for Round 2.

---

## 8. Limitations and what is not proven yet

- **Usability target not measured.** “4 of 5 testers finish without help” from Round 1 remains a **target**. No moderated user test has been run yet; we do not claim it as achieved.
- **AI path is mock-tested only.** No Gemini API key was available; both public links run rules-only. The trust-model tests mock the model response.
- **Hosting is not fully managed.** The stable link is a static GitHub Pages mirror (rules run in-browser, no API route). The full Node build is on a temporary tunnel from the build machine. A managed deployment (e.g. Vercel) is a next step once an account is available; the repo runs locally meanwhile.
- **Rate limit is per server process, in memory.** It is a friendly abuse guard (20 analyses per minute per IP), not a billing-grade distributed quota; a restart resets counters and separate instances keep separate counters.
- **Browser-only saving is per browser.** Clearing browser data or using another device loses the saved request and review; nothing is stored on the server.
- **Heuristic rules, not perfect comprehension.** Complex or unusual phrasing can be mislabelled, which is why every label shows its quote, the source stays read-only and any label can be overridden.
- **Accessibility is a target.** Automated 390 px mobile and form-interaction checks pass; a full manual WCAG 2.2 AA audit with assistive technology, including screen readers, is still to do — no certification is claimed.
- **Out of scope by design:** accounts, file uploads, payments, CRM/email integrations, auto-send and server-side history.
