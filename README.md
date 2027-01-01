# BriefReady — by TechVanta

**Turn a vague client request into an evidence-backed brief, deliverables checklist and ranked client questions — before you quote or start work.**

Built for **We Code Coders — Round 2: The Build**.

| | |
| --- | --- |
| **Live app — stable link (no sign-in)** | **https://aryaray05.github.io/briefready/** |
| **Full-stack server (temporary HTTPS tunnel)** | https://ohwgg2-ip-152-58-138-236-free.tunnelmole.net |
| **Source code** | https://github.com/aryaray05/briefready |
| **Round 2 project report (PDF)** | [`docs/BriefReady-Round2-Project-Report.pdf`](docs/BriefReady-Round2-Project-Report.pdf) |
| **Team** | TechVanta — Arya Ray (AI Systems & Product Lead), Soumili Dey (Frontend & Backend Lead) |

> **Two public links, same product.**
> - The **GitHub Pages link** is the permanent, no-sign-in mirror. It is a static export of this same app (`gh-pages` branch) where the identical rules engine and Evidence Guard run locally in the browser. It is rules-only: no request leaves the page and the server-side AI adapter is not connected.
> - The **tunnelmole link** is the Node production build of this repository, served from the project machine over a temporary public HTTPS tunnel. It exposes `POST /api/analyze` and `/api/health` (including the 20-per-minute rate limit), and is the link the API contract test ran against. It runs rules-only today because no Gemini key was available in the build environment. It stops working if the tunnel process or machine stops.
>
> If either link is unavailable, run `npm ci && npm run build && npm run start` and open `http://localhost:3000` — every feature works with no environment variables.

Also in `docs/`: [Round 2 submission answers](docs/ROUND2-SUBMISSION.md) · [How the static mirror was built](docs/static-mirror.md) · [Round 2 project report (PDF)](docs/BriefReady-Round2-Project-Report.pdf).

![BriefReady review workspace](docs/screenshots/04-review-evidence-highlight.png)

## What it does

Paste a client's message (10–8,000 characters). BriefReady reads it and returns:

- **A quote-readiness verdict at the top** — **Ready to quote** only when Deliverable, Pages & scope, Features, Deadline and Budget are all **Confirmed**; otherwise **Not ready to quote** with the names of the open fields. A compact one-line engine note sits below it.
- **A draft brief with nine fields**, grouped under **Confirmed requirements**, **Unclear wording** and **Decisions still missing**. Each field is a compact row (label, value, state) that expands to show the plain-language reason, evidence quotes, label buttons and value editor.
- **Three honest labels** — `Confirmed`, `Unclear`, `Missing`. Unresolved fields read **To be confirmed**; nothing is guessed. On an Unclear or Missing row you can type the agreed fact and press **Confirm** — the text stays a draft until then, so nothing is marked Confirmed per keystroke, and changing a label never erases what you typed. Any label can be overridden, any value edited, and changed fields are marked **Edited by you**.
- **A read-only mirror of the original request** with flagged wording highlighted: hedges (including Hindi hedges such as *shayad*, *lagbhag*, *thoda*), vague wording (`modern`, `simple and premium`…), urgency without a calendar date (`ASAP`), and reference examples (`something like X`). Clicking a quote in the brief highlights the exact source sentence — clicking a flagged word highlights it too.
- **A deliverables checklist** — one row per product, page, feature or asset named in the brief (commas and `+` split lists), with unclear items marked **(to confirm)** and no budget, deadline, audience or sign-off filler. Empty briefs ask you to confirm what is being delivered. Tick items off, edit inline, add your own; brief edits flow through unless you have customised a line.
- **Ranked client questions** ordered by impact, with the top three marked **Ask first**. They stay in step with the brief: resolving a field removes its automatic question, reopening the field brings it back, and your own edits, removals and custom questions are kept. **Send on WhatsApp** and **Send email** share a short greeting plus the top three current questions.
- **Copy-ready hand-off** — **Copy brief** produces a clean, client-sendable message: one line per field (`Label: value`), the client's quote for confirmed and unclear items, then the original request quoted; no internal reasons, scores or labels. **Copy full pack** adds the deliverables checklist and the client questions. Checklist and questions can also be copied on their own.
- **Saved only in this browser** — the request and review are saved in `localStorage` and restored after a reload. **New request** and re-analysing an edited review ask before replacing your edits. The landing screen says so plainly, and keeps the note that the text is sent to the server and, when an AI key is configured, to Google's Gemini API for quote extraction only.

The whole workflow — **Paste → Inspect → Confirm → Edit → Ask** — works end-to-end with **no sign-in, no walkthrough and no server-side storage**.

### Screenshots

| Paste | Review & evidence |
| --- | --- |
| ![Landing](docs/screenshots/01-landing-desktop.png) | ![Evidence highlight](docs/screenshots/04-review-evidence-highlight.png) |
| **Deliverables checklist** | **Ranked questions** |
| ![Deliverables checklist](docs/screenshots/06-review-checklist.png) | ![Questions](docs/screenshots/07-review-questions.png) |
| **Mobile (390 px)** | **Mobile review** |
| ![Mobile landing](docs/screenshots/08-mobile-landing.png) | ![Mobile review](docs/screenshots/09-mobile-review.png) |

## The trust model: “The model suggests. Our code decides.”

An AI model is allowed to make one kind of suggestion: *this field may be mentioned in this exact quote*. It never sets a field's state or value.

1. **Verbatim only.** The optional Gemini layer returns `{ field, quote }` pairs as JSON. Any quote that is not an exact span of the original request is dropped and counted (`droppedQuotes`). If a returned item proposes anything else (a state, a value), it is ignored.
2. **Code reads the sentence.** The server expands the quote to the whole sentence and checks it for hedges (`maybe`, `might`, `thinking about`, *shayad*, *lagbhag*…), vague wording (`modern`, `premium`, `simple`…), reference examples (`something like X`), negation and missing specifics.
3. **State rules.**
   - No supporting evidence → **Missing** (never guessed).
   - Evidence whose sentence is hedged, vague, a reference example, negated or under-specified → **Unclear**.
   - Clean, specific, verbatim evidence → **Confirmed** — a deadline needs a real calendar date (urgency words like ASAP, non-dates and past dates do not count; conflicting dates make it Unclear), and a budget needs an actual currency amount tied to budget wording (₹, Rs, INR, $, USD, k, lakh and plain amounts are read; conflicting budgets make it Unclear). A bare number with no budget cue is not treated as a budget.
4. **Rules are always on.** A deterministic rules engine scans the request for all nine fields — including money forms, product words, festival dates and Hindi hedges — so the app still works fully if the model is unavailable or omits something.
5. **Fallback is visible.** Without a Gemini key, or if the model call fails or times out, the review shows a **Rules-only fallback** line explaining why. Every quote shown is still a real span of the original request.
6. **The human has the last word.** Override any label or edit any value. Overrides are marked **Edited by you**, counted separately, and exported in the copied brief.

No API key is required to use or evaluate the app.

## Feature list (all working in this build)

**Input & analysis**
- Paste box with live character counter (10–8,000 characters), `Ctrl/⌘ + Enter` to analyse, four one-click example requests.
- Client-side validation, 35 s request timeout, in-flight guard against double submission, friendly error messages.
- Server route `POST /api/analyze` with Zod validation, `Cache-Control: no-store`, JSON error bodies and a simple in-memory rate limit of **20 analyses per minute per IP** (HTTP 429 with a friendly message, `Retry-After` and rate-limit headers; invalid requests are validated first and not counted).
- Optional Gemini extraction via REST (`GEMINI_API_KEY`, default model **`gemini-3.5-flash-lite`**, no `temperature` override), 16 s timeout, friendly failure reasons, never required. The key is read only on the server (`lib/gemini.ts`, called by the API route), sent in the `x-goog-api-key` header and never exposed through `NEXT_PUBLIC_`.
- Deterministic rules engine for nine fields: deadline and budget evidence rules (real calendar date, currency amount, past dates, conflicts), money formats, product words, festival date cues, "something like X" examples, English and Hindi hedges, vague terms and negation.
- Evidence Guard pipeline (quote verification → sentence check → code-decided state) and concise engine note (model items and dropped quotes when AI is used; no rule-match counts or timings).

**Review workspace**
- Verdict card: **Ready to quote** only when Deliverable, Pages & scope, Features, Deadline and Budget are all Confirmed; otherwise **Not ready to quote** and the open fields are named.
- Compact expandable field rows (label, value, state badge) that open to the reason, evidence quotes with in-context sentence, draft input + **Confirm**, three-state label controls, reset-to-analysis and state-aware notes (for example a reminder that a bare number without budget wording was not treated as a budget).
- Draft-then-confirm editing for Unclear/Missing fields: typing stores a draft, **Confirm** applies the value, changing a label never wipes typed text.
- Grouped brief sections: **Confirmed requirements**, **Unclear wording**, **Decisions still missing**.
- Read-only original request panel with three flag styles (hedge, vague wording, no calendar date), legend, clickable flag chips and active-quote highlighting. On phones the brief comes first and the request is collapsed above it; tapping a quote opens the request and highlights it.
- **Copy brief** (clean client-sendable text: one `Label: value` line per field, client quote for confirmed/unclear items, original request quoted at the end, no internal reasons or scores), **Copy full pack** (brief + deliverables checklist + client questions), plus separate copy actions for the checklist and questions, with clipboard fallback and toast confirmation.
- **Deliverables checklist**: one row per product/page/feature/asset, commas and `+` split into separate rows, unclear items marked **(to confirm)**, no budget/deadline/audience/sign-off rows, empty brief → “Confirm what is being delivered”. Tick-off with progress bar, inline editing, custom rows, automatic resync from brief edits unless a row was edited or added.
- **Client questions** ranked by impact with High / Medium / Low badges and top-three **Ask first** markers; they stay in step with field edits (auto questions disappear when resolved, return when reopened, stay deleted if you removed them, custom questions are kept). Edit, reset, remove, add — and **Send on WhatsApp** (`https://wa.me/?text=…`) or **Send email** (`mailto:…`) with a short greeting and the top three current questions, URL-encoded.
- **Saved only in this browser**: request and review saved in `localStorage`, restored after reload; unedited reviews are replaced without a prompt, edited reviews trigger an accessible confirmation dialog (focus starts on cancel, Escape cancels, Tab is trapped, focus is restored) before **New request** or re-analysis discards them. Privacy wording says “saved only in this browser” throughout and keeps the Google Gemini note.
- Edit request without losing the current review (“Back to my review”); “New request” clears the request, review and the saved browser copy.

**Accessibility & responsiveness**
- Semantic landmarks and headings, skip link, labelled controls, tablist with arrow/Home/End keys and `aria-selected`, live regions for status/toasts, visible focus rings, `aria-pressed` toggles, accessible modal dialog with focus management and Escape, reduced-motion support, high-contrast dark palette.
- Responsive from 390 px mobile to wide desktop with no horizontal overflow: on phones the brief comes before the source panel, which is collapsed until opened with “Show original request” or by tapping a quote; the mobile header keeps edit, new-request and copy-pack actions.
- Inter + JetBrains Mono loaded from Google Fonts with system fallbacks (the layout still works if the font request is blocked), plus metadata, Open Graph/Twitter tags and favicon.

**Explicitly out of scope (as in the Round 1 plan)**
- Accounts, file uploads, payments, CRM/email integrations, auto-sending messages and server-side brief history. Nothing is stored on the server; the current request and review are saved only in this browser (`localStorage`) so a reload keeps them.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript 7.1.2 |
| Styling | Tailwind CSS v4.3.5 (CSS-first `@theme` tokens), `class-variance-authority`, `tailwind-merge`, `clsx`; no component-library CLI |
| Validation | Zod 4.6.7 |
| AI (optional) | Gemini REST `generateContent` with structured JSON-only prompt; default `gemini-3.5-flash-lite`; no SDK dependency |
| Icons | lucide-react 1.97.0 |
| Tests | Vitest 5.1.2 (analysis, Evidence Guard, workspace logic, storage, Gemini adapter, rate limiter), Playwright 1.66.1 (browser E2E) |

### Architecture

```
Browser (Next.js client)
  ├─ localStorage (lib/storage.ts): request + review saved only in this browser; restored after mount
  └─ POST /api/analyze  { text }
        ├─ Zod validation (10..8000 chars) → 400 JSON on invalid input (not counted)
        ├─ rate limit (lib/rate-limit.ts): 20 analyses / minute / IP → 429 JSON + Retry-After
        ├─ optional Gemini quote extraction (16s timeout; default gemini-3.5-flash-lite; skipped without key)
        │     returns only [{ field, quote }]; state/value never trusted or used
        ├─ rules engine (lib/analyzer.ts): field patterns, dates, currency, hedges, vague terms
        ├─ Evidence Guard (lib/analyzer.ts): exact-span check → sentence check → code-decided state
        └─ ranked questions (weight × state × priority gaps) → JSON (no-store)
  └─ workspace state (lib/workspace.ts): editable fields, draft + Confirm, verdict, grouped brief,
        deliverables checklist, synced questions, share links, copy exporters
```

Key files: `app/api/analyze/route.ts` (API), `lib/analyzer.ts` (rules + Evidence Guard + question ranking), `lib/patterns.ts`, `lib/values.ts`, `lib/workspace.ts` (editing, checklist, questions, verdict, share links, copy exporters), `lib/storage.ts` (browser-only persistence), `lib/rate-limit.ts`, `lib/gemini.ts`, `components/briefready-app.tsx`, `components/ui/confirm-dialog.tsx` and the review/source/tab components.

### Run locally

```bash
npm ci
npm run dev          # http://localhost:3000
# or a production build
npm run build && npm run start
# static GitHub Pages export
npm run build:static # writes the static site to out/
```

Optional AI extraction (the app works without it):

```bash
# .env.local — server-side only; never prefix these with NEXT_PUBLIC_
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.5-flash-lite   # optional; this is the default
```

For the public links tested here, both deployments run **rules-only** because no Gemini key was available in the build environment. The Gemini path is covered with mocked tests; add a key on any Node host to enable it.

The `gh-pages` branch holds the static mirror. Both builds use `analyze()` from `lib/client-analysis.ts`: a normal Node build calls `POST /api/analyze`, while `npm run build:static` enables browser-side rules and exports under `basePath: '/briefready'`. The build script omits `app/api/` from a temporary source copy, so the API route remains available in the server build. Browser storage, share links and confirm-before-replace work identically in both builds. See [`docs/static-mirror.md`](docs/static-mirror.md) for details.

### Tests

```bash
npm run lint         # tsc --noEmit
npm test             # vitest run  (99 tests, 6 files)
npm run test:e2e     # Playwright against the local production build (needs Google Chrome)
E2E_BASE_URL=https://your-deployment-url npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts
# static mirror (no API route there, so skip the API contract test):
E2E_BASE_URL=https://aryaray05.github.io/briefready/ npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts --grep-invert "API contract"
```

Latest real results (31 Dec 2026):

| Check | Result |
| --- | --- |
| `tsc --noEmit` | pass |
| `next build` | pass (`/` static, `/api/analyze` + `/api/health` dynamic) |
| Vitest (`npm test`) | **99 / 99 tests pass** in 6 files: analyzer 10, evidence oracle 28, workspace 35, storage 12, Gemini adapter 7, rate limiter 7 |
| Labelled evaluation set (`reports/evaluation.json`) | **10 requests, 44/44 expected gaps turned into ranked questions (100%), top-3 order matches expectations for all 10** |
| Playwright browser E2E — local production build | **13 / 13 pass** (12 functional + 1 screenshot capture), 44.4 s |
| Playwright browser E2E — full-stack server over public HTTPS tunnel, fresh browser contexts | **11 / 11 functional tests pass** (core, hedged, verdict, API contract, mobile, 5 persistence, share), 1.3 min |
| Playwright browser E2E — GitHub Pages mirror, fresh browser contexts | **10 / 10 functional tests pass** (API contract skipped — no server route), 32.3 s |

What the automated tests actually check:
- **Evidence Guard oracle**: every piece of evidence is an exact span of the original request; nothing hedged, vague or without a real date/amount is ever `Confirmed`; unresolved fields carry no confirmed evidence.
- **Deadline and budget rules**: cues, complete calendar dates, past-date rejection, conflicting dates/budgets, money formats (₹, Rs, lakh, k), bare numbers without a budget cue, urgency words and Hindi hedges, and deterministic `now`.
- **Model distrust**: a fabricated model quote is dropped; a model-proposed state/value is ignored; a hedged model quote becomes `Unclear`; adapter sends the key only in a header, defaults to `gemini-3.5-flash-lite` with no `temperature`, and falls back on bad JSON or shapes.
- **Labelled dataset**: 10 hand-labelled requests covering hedged payments, clear store, fitness MVP, estimated budget, exclusions, vague style and fully specified requests — expected state for all nine fields, expected gaps, and expected top-3 question order.
- **Workspace logic**: question sync with field edits, draft + Confirm behaviour, grouped brief and clean client copy, deliverables checklist rows, verdict logic, clean brief/full-pack output, share message and URL encoding.
- **Browser workflow**: example chip → analyze → verdict → evidence highlight → flag chips → label override/draft+Confirm/reset → checklist sync, tick and custom item → question order, edit, add, remove → WhatsApp/email share links → clipboard contents for brief/checklist/questions/pack → edit request/back → new request confirmation.
- **Persistence**: request text saved and restored; edited review restored after reload; New request and re-analyze ask before replacing edits (cancel, Escape, confirm); saved copy removed on discard; privacy wording says “saved only in this browser” and keeps the Google note.
- **API contract and rate limit**: health check, 400s for short/long/wrong-type/malformed bodies, `no-store` header, verbatim evidence spans, `To be confirmed` placeholders; 20 requests allowed per minute per IP, the 21st returns a friendly 429 with `Retry-After`, another IP still has its own allowance, and invalid requests are rejected before counting.
- **Mobile 390 px**: no horizontal overflow, brief before source, request collapsed and opened by tapping a quote, quote highlighting, copy pack, checklist edit, share links reachable and header edit action.
- **Same flows on both public links**: the GitHub Pages mirror passes the core workflow, hedged-request, verdict, mobile, persistence and share tests; the tunnel server additionally passes the API contract test.

Not yet measured: the Round 1 target “4 of 5 testers finish without help” is a **usability target**, not a result — no moderated user test has been run yet. That remains open and is not claimed as achieved.

## Changes from the Round 1 plan

- **Built as planned:** Next.js + TypeScript + Tailwind, optional Gemini structured extraction, deterministic rules fallback, nine fields, three-state labels, read-only source mirror, Evidence Guard, ranked questions, editable checklist and questions, copy hand-off, no sign-in, no database.
- **UI components:** instead of generating shadcn/ui components via CLI, we wrote small accessible Tailwind primitives in `components/ui/` using `cva` — fewer dependencies and full control of the theme and keyboard behaviour.
- **Two small additions during the build:** custom checklist items/questions, and an “Edit request” mode that keeps your current edits while you revise the wording and re-analyse.
- **Gemini adapter:** implemented as a direct REST call with a strict JSON-only prompt and robust fallback reasons rather than via an SDK.
- **Hosting:** the plan named Vercel-style server deployment. The code is ready for it (no database, one optional env var), but no managed-hosting account was available in the build environment. Instead there are two public links: a **permanent GitHub Pages mirror** (static export, analyzer runs in-browser, rules-only) and a **temporary HTTPS tunnel** to the Node production build on the build machine (real `/api/analyze` route). If the tunnel is down, the Pages mirror still works and the repo runs locally with two commands.
- **AI extraction not live-tested:** no Gemini API key was available, so both public links demonstrate the rules-only path; AI quote verification is verified through mocked unit tests only.
- **Round 2 review fixes (31 Dec 2026):** (1) deadline and budget evidence rules — cues, real calendar dates, past-date rejection, conflicts and a money guard; (2) money forms, product words, festival dates, “something like X” and Hindi hedges; (3) client questions stay in step with field edits; (4) Unclear/Missing fields use a draft input + Confirm, and label changes keep typed text; (5) grouped brief and a clean client-sendable Copy brief plus a full hand-off pack; (6) Deliverables checklist rebuilt as one row per deliverable; (7) quote-readiness verdict at the top, compact expandable field rows, the rules-only box reduced to one line, and a phones layout where the brief comes first and the request is collapsed; (8) request and review saved only in this browser with confirm-before-replace; (9) “Send on WhatsApp” and “Send email” for the top three current questions; (10) default model `gemini-3.5-flash-lite`, no `temperature`, and a 20-per-minute-per-IP limit on `/api/analyze` with the API key kept server-side.

## Three major improvements planned for Round 3

*Sharing the top three questions on WhatsApp and by email ships today; the client reply link below is still a Round 3 capability.*

1. **Client Clarification Loop — from ranked questions to confirmed answers.**
   Turn the question list into a shareable, no-sign-in client review link. The client answers the ranked questions (or edits a field); each answer arrives back as a new quoted source, Evidence Guard re-checks it, and the field can only move to Confirmed when the reply is specific (real date, real budget). Brief history and an audit trail of client vs freelancer edits are stored only when the freelancer opts in. *Why it matters:* it closes the loop between finding gaps and resolving them, cutting the back-and-forth. *Success measure:* on 10 seeded reviews, ≥80% of shared reviews receive at least one resolved gap, and no vague client reply is promoted to Confirmed.
2. **Multi-source ingestion with conflict detection.**
   Accept an email thread, chat export, PDF/DOCX proposal or statement of work alongside the original request. Each fact keeps its document, page/paragraph and verbatim quote. When two sources disagree (for example a $4,500 budget in an email and $6,000 in call notes), BriefReady marks the field **Unclear — conflicting sources** and generates a question quoting both sides instead of silently picking one. *Why it matters:* real client requirements live across several messages, and contradictions are where quotes go wrong. *Success measure:* detect every planted conflict across a 10-document labelled set and keep every quote traceable to its source location.
3. **Scope Guard — change-order checks against the confirmed brief.**
   After a brief is confirmed, paste any follow-up client message. BriefReady diffs it against the confirmed baseline, shows what is new, changed or contradictory, flags impact on budget, deadline and features, and drafts a change-order question (or an updated brief version) for the freelancer to approve. *Why it matters:* scope creep is the costly failure after the brief is signed off. *Success measure:* on 15 simulated follow-up messages, catch every planted scope change, flag every budget/deadline conflict, and produce zero false “no change” results on changed scope.

## AI tools and reuse disclosure

- **AI coding assistant:** the implementation, tests, docs and report were built with an AI coding assistant (OpenCode) and reviewed/run by the team. No code was copied from other hackathon submissions.
- **Runtime AI:** an optional Gemini model call is part of the product itself (quote suggestions only). The live deployments currently have no key configured, so they run rules-only.
- **Reuse:** no external UI templates or copied project code; open-source dependencies are listed in `package.json` and `package-lock.json`. The Round 1 concept, trust model and palette come from the team's own submitted Round 1 deck.
- **Data:** the 10 labelled evaluation requests and all example prompts were written by the team for this project; no real client data is included.

## Team

**TechVanta** — Arya Ray (AI Systems & Product Lead) · Soumili Dey (Frontend & Backend Lead)
