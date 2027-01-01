# BriefReady — by TechVanta

**Turn a vague client request into an evidence-backed brief, deliverables checklist and ranked client questions — before you quote or start work.**

Built for **We Code Coders — Round 2: The Build**. Round 3 improvements are developed on the `round3` branch.

| | |
| --- | --- |
| **Live app — stable link (no sign-in)** | **https://aryaray05.github.io/briefready/** |
| **Full-stack server (temporary HTTPS tunnel)** | https://ohwgg2-ip-152-58-138-236-free.tunnelmole.net |
| **Source code** | https://github.com/aryaray05/briefready |
| **Round 2 project report (PDF)** | [`docs/BriefReady-Round2-Project-Report.pdf`](docs/BriefReady-Round2-Project-Report.pdf) |
| **Team** | TechVanta — Arya Ray (AI Systems & Product Lead), Soumili Dey (Frontend & Backend Lead) |

> **Round 2 deployment notes.** The Pages URL is a static, rules-only build on `gh-pages`; the temporary tunnel URL is a Node build with `/api/analyze` and `/api/health`. Those public builds predate the Round 3 work on this branch. Round 3 checks below ran against the local production and static builds. The Pages URL will receive these changes after a publish request.
>
> To try this branch locally, run `npm ci && npm run build && npm run start` and open `http://localhost:3000` — no environment variables are needed.

Also in `docs/`: [Round 3 notes](docs/ROUND3-NOTES.md) · [Round 2 submission answers](docs/ROUND2-SUBMISSION.md) · [How the static mirror was built](docs/static-mirror.md) · [Round 2 project report (PDF)](docs/BriefReady-Round2-Project-Report.pdf).

## Round 3 status

The `round3` branch now includes the Client Clarification Loop, named multi-source analysis and Scope Guard. The GitHub Pages link above is still the previously published build; these branch changes are waiting for a publish request.

- **Client Clarification Loop:** share open questions and confirmed lines, collect a no-sign-in reply, and accept or reject each response.
- **Multiple sources:** paste or upload up to 10 named text, PDF or DOCX sources. WhatsApp exports are filtered to the selected client, and evidence keeps its source and location.
- **Scope Guard:** save agreed version 1, check a follow-up against it, review new/changed/contradictory details, and approve version 2 while retaining version 1.

All three features use the shared `analyze()` helper, so they work in both the server build and the static GitHub Pages build.

![BriefReady review workspace](docs/screenshots/04-review-evidence-highlight.png)

## What it does

Paste a client's message (10–8,000 characters). BriefReady reads it and returns:

- **A quote-readiness verdict at the top** — **Ready to quote** only when Deliverable, Pages & scope, Features, Deadline and Budget are all **Confirmed**; otherwise **Not ready to quote** with the names of the open fields. A compact one-line engine note sits below it.
- **A draft brief with nine fields**, grouped under **Confirmed requirements**, **Unclear wording** and **Decisions still missing**. Each field is a compact row (label, value, state) that expands to show the plain-language reason, evidence quotes, label buttons and value editor.
- **Three honest labels** — `Confirmed`, `Unclear`, `Missing`. Unresolved fields read **To be confirmed**; nothing is guessed. On an Unclear or Missing row you can type the agreed fact and press **Confirm** — the text stays a draft until then, so nothing is marked Confirmed per keystroke, and changing a label never erases what you typed. Any label can be overridden, any value edited, and changed fields are marked **Edited by you**.
- **A read-only mirror of the original request** with flagged wording highlighted: hedges (including Hindi hedges such as *shayad*, *lagbhag*, *thoda*), vague wording (`modern`, `simple and premium`…), urgency without a calendar date (`ASAP`), and reference examples (`something like X`). Clicking a quote in the brief highlights the exact source sentence — clicking a flagged word highlights it too.
- **A deliverables checklist** — one row per product, page, feature or asset named in the brief (commas and `+` split lists), with unclear items marked **(to confirm)** and no budget, deadline, audience or sign-off filler. Empty briefs ask you to confirm what is being delivered. Tick items off, edit inline, add your own; brief edits flow through unless you have customised a line.
- **Ranked client questions** ordered by impact, with the top three marked **Ask first**. They stay in step with the brief: resolving a field removes its automatic question, reopening the field brings it back, and your own edits, removals and custom questions are kept. **Send on WhatsApp** and **Send email** share a short greeting plus the top three current questions.
- **Client Clarification Loop** — create a URL-hash link with open questions and confirmed lines. Clients answer on a phone without signing in; review each reply beside the current value and accept or reject it. Client changes can be recorded in optional history.
- **Named multi-source analysis** — combine pasted text, `.txt`, `.pdf` and `.docx` sources. WhatsApp timestamps and system lines are removed, only the selected client's messages count, and every quote shows its source and page, paragraph or message date. Different budgets, dates, page counts and wanted/refused features are marked as conflicts.
- **Scope Guard** — mark the current brief as agreed version 1, compare a client follow-up, review New/Changed/Contradicts items and any unclassified text, then approve version 2. The change-request draft can be copied or opened in WhatsApp or email; price and delivery-date effects stay visible.
- **Copy-ready hand-off** — **Copy brief** produces a clean, client-sendable message: one line per field (`Label: value`), the client's quote for confirmed and unclear items, then the original request quoted; no internal reasons, scores or labels. **Copy full pack** adds the deliverables checklist and the client questions. Checklist and questions can also be copied on their own.
- **Saved only in this browser** — request, review, named sources and Scope Guard versions are saved in `localStorage` and restored after a reload. **New request** and re-analysing an edited review ask before replacing your edits. The landing screen says so plainly, and keeps the note that the text is sent to the server and, when an AI key is configured, to Google's Gemini API for quote extraction only.

The whole workflow — **Paste → Inspect → Confirm → Edit → Ask → Agree → Check follow-up → Approve** — works end-to-end with **no sign-in, no database and no server-side storage**.

### Screenshots

| Paste | Review & evidence |
| --- | --- |
| ![Landing](docs/screenshots/01-landing-desktop.png) | ![Evidence highlight](docs/screenshots/04-review-evidence-highlight.png) |
| **Deliverables checklist** | **Ranked questions** |
| ![Deliverables checklist](docs/screenshots/06-review-checklist.png) | ![Questions](docs/screenshots/07-review-questions.png) |
| **Mobile (390 px)** | **Mobile review** |
| ![Mobile landing](docs/screenshots/08-mobile-landing.png) | ![Mobile review](docs/screenshots/09-mobile-review.png) |
| **Named sources** | **Scope Guard review** |
| ![Named source entry](docs/screenshots/10-named-sources.png) | ![Scope Guard follow-up](docs/screenshots/11-scope-guard-review.png) |
| **Approved version 2** | |
| ![Scope Guard version 2](docs/screenshots/12-scope-guard-version2.png) | |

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

**Current limits**
- Scanned PDFs do not have OCR; upload a PDF with selectable text or use its text/DOCX source.
- Scope Guard currently supports the first agreed version and one approved version 2. It conservatively sends unclear or unclassified wording to **Needs your review**; it does not interpret every possible paraphrase.
- No accounts, database, payments, CRM/email integrations or auto-sending. Everything is saved only in this browser (`localStorage`).

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript 7.1.2 |
| Styling | Tailwind CSS v4.3.5 (CSS-first `@theme` tokens), `class-variance-authority`, `tailwind-merge`, `clsx`; no component-library CLI |
| Validation | Zod 4.6.7 |
| Browser document parsing | pdfjs-dist 6.5.438 and mammoth 1.13.1 (loaded only for matching uploads) |
| AI (optional) | Gemini REST `generateContent` with structured JSON-only prompt; default `gemini-3.5-flash-lite`; no SDK dependency |
| Icons | lucide-react 1.97.0 |
| Tests | Vitest 5.1.2 (analysis, Evidence Guard, workspace logic, storage, Gemini adapter, rate limiter), Playwright 1.66.1 (browser E2E) |

### Architecture

```
Browser (Next.js client)
  ├─ analyze() (lib/client-analysis.ts)
  │     ├─ normal build → POST /api/analyze
  │     └─ static build → analyzeRequest() in the browser
  ├─ local source extraction (lib/source-documents.ts): TXT/PDF/DOCX + filtered WhatsApp messages
  ├─ Scope Guard (lib/scope-guard.ts): follow-up review + local version snapshots
  ├─ workspace state (lib/workspace.ts): editing, checklist, questions, share links + exporters
  └─ localStorage (lib/storage.ts): request, sources, review + versions; restored after mount
Server (normal Node build only)
  └─ POST /api/analyze  { text }
        ├─ Zod validation (10..8000 chars) → 400 JSON on invalid input (not counted)
        ├─ rate limit (lib/rate-limit.ts): 20 analyses / minute / IP → 429 JSON + Retry-After
        ├─ optional Gemini quote extraction (16s timeout; default gemini-3.5-flash-lite; skipped without key)
        │     returns only [{ field, quote }]; state/value never trusted or used
        ├─ rules engine (lib/analyzer.ts): field patterns, dates, currency, hedges, vague terms
        ├─ Evidence Guard (lib/analyzer.ts): exact-span check → sentence check → code-decided state
  └─ ranked questions (weight × state × priority gaps) → JSON (no-store)
```

Key files: `app/api/analyze/route.ts` (API), `lib/analyzer.ts` (rules + Evidence Guard + question ranking), `lib/multi-source.ts` and `lib/source-documents.ts` (local source extraction and conflict detection), `lib/scope-guard.ts` (follow-up classification and version snapshots), `lib/workspace.ts` (editing, checklist, questions, verdict, share links, copy exporters), `lib/storage.ts` (browser-only persistence), `lib/rate-limit.ts`, `lib/gemini.ts`, `components/briefready-app.tsx`, `components/scope-guard-panel.tsx` and the review/source/tab components.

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

The Round 2 public deployments ran **rules-only** because no Gemini key was available in their build environment. Round 3 local checks also used rules-only mode. The Gemini path is covered with mocked tests; add a key on any Node host to enable it.

The `gh-pages` branch holds the published static mirror. Both builds use `analyze()` from `lib/client-analysis.ts`: a normal Node build calls `POST /api/analyze`, while `npm run build:static` enables browser-side rules and exports under `basePath: '/briefready'`. The build script omits `app/api/` from a temporary source copy, so the API route remains available in the server build. Client links, local document parsing, Scope Guard and browser storage use the same browser-side paths in either build. See [`docs/static-mirror.md`](docs/static-mirror.md) for details.

### Tests

```bash
npm run lint         # tsc --noEmit
npm test             # vitest run  (121 tests, 9 files)
npm run test:e2e     # Playwright against the local production build (17 tests; needs Google Chrome)
E2E_BASE_URL=https://your-deployment-url npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/multi-source.spec.ts tests/e2e/persistence-scope-guard.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts
# static mirror (no API route there, so skip the API contract test):
E2E_BASE_URL=https://aryaray05.github.io/briefready/ npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts tests/e2e/multi-source.spec.ts tests/e2e/persistence-scope-guard.spec.ts tests/e2e/persistence.spec.ts tests/e2e/share.spec.ts --grep-invert "API contract"
```

Latest real results (2 Jan 2027):

| Check | Result |
| --- | --- |
| `tsc --noEmit` | pass |
| `next build` | pass (`/` static, `/api/analyze` + `/api/health` dynamic) |
| `npm run build:static` | pass (static GitHub Pages files written to `out/`) |
| Vitest (`npm test`) | **121 / 121 tests pass** in 9 files, including 15 labelled Scope Guard follow-ups and the 10-source conflict fixture |
| Labelled evaluation set (`reports/evaluation.json`) | **10 requests, 44/44 expected gaps turned into ranked questions (100%), top-3 order matches expectations for all 10** |
| Playwright browser E2E — local production build | **17 / 17 pass** (16 functional + 1 screenshot capture), 1.0 min |
| Round 2 public tunnel E2E | Historical Round 2 result; Round 3 was not deployed to the tunnel. |
| Round 2 GitHub Pages E2E | Historical Round 2 result; Round 3 was not deployed to `gh-pages`. |

What the automated tests actually check:
- **Evidence Guard oracle**: every piece of evidence is an exact span of the original request; nothing hedged, vague or without a real date/amount is ever `Confirmed`; unresolved fields carry no confirmed evidence.
- **Deadline and budget rules**: cues, complete calendar dates, past-date rejection, conflicting dates/budgets, money formats (₹, Rs, lakh, k), bare numbers without a budget cue, urgency words and Hindi hedges, and deterministic `now`.
- **Model distrust**: a fabricated model quote is dropped; a model-proposed state/value is ignored; a hedged model quote becomes `Unclear`; adapter sends the key only in a header, defaults to `gemini-3.5-flash-lite` with no `temperature`, and falls back on bad JSON or shapes.
- **Labelled dataset**: 10 hand-labelled requests covering hedged payments, clear store, fitness MVP, estimated budget, exclusions, vague style and fully specified requests — expected state for all nine fields, expected gaps, and expected top-3 question order.
- **Workspace logic**: question sync with field edits, draft + Confirm behaviour, grouped brief and clean client copy, deliverables checklist rows, verdict logic, clean brief/full-pack output, share message and URL encoding.
- **Browser workflow**: example chip → analyze → verdict → evidence highlight → flag chips → label override/draft+Confirm/reset → checklist sync, tick and custom item → question order, edit, add, remove → WhatsApp/email share links → clipboard contents for brief/checklist/questions/pack → edit request/back → new request confirmation.
- **Persistence**: request text saved and restored; edited review restored after reload; New request and re-analyze ask before replacing edits (cancel, Escape, confirm); saved copy removed on discard; privacy wording says “saved only in this browser” and keeps the Google note.
- **Multi-source and Scope Guard**: a labelled 10-document fixture checks planted budget, date, page-count and feature conflicts with traceable quotes; a 15-case follow-up fixture checks New/Changed/Contradicts and review-needed language; browser tests cover upload, approval, version history, persistence and the 390 px layout.
- **API contract and rate limit**: health check, 400s for short/long/wrong-type/malformed bodies, `no-store` header, verbatim evidence spans, `To be confirmed` placeholders; 20 requests allowed per minute per IP, the 21st returns a friendly 429 with `Retry-After`, another IP still has its own allowance, and invalid requests are rejected before counting.
- **Mobile 390 px**: no horizontal overflow, brief before source, request collapsed and opened by tapping a quote, quote highlighting, copy pack, checklist edit, share links reachable and header edit action.
- **Round 3 public checks**: not run; neither the public tunnel nor `gh-pages` has received the Round 3 branch.

Not yet measured: the Round 1 target “4 of 5 testers finish without help” is a **usability target**, not a result — no moderated user test has been run yet. That remains open and is not claimed as achieved.

## Changes from the Round 1 plan

- **Built as planned:** Next.js + TypeScript + Tailwind, optional Gemini structured extraction, deterministic rules fallback, nine fields, three-state labels, read-only source mirror, Evidence Guard, ranked questions, editable checklist and questions, copy hand-off, no sign-in, no database.
- **UI components:** instead of generating shadcn/ui components via CLI, we wrote small accessible Tailwind primitives in `components/ui/` using `cva` — fewer dependencies and full control of the theme and keyboard behaviour.
- **Two small additions during the build:** custom checklist items/questions, and an “Edit request” mode that keeps your current edits while you revise the wording and re-analyse.
- **Gemini adapter:** implemented as a direct REST call with a strict JSON-only prompt and robust fallback reasons rather than via an SDK.
- **Historical Round 2 hosting:** a permanent GitHub Pages mirror (static export, rules-only) and a temporary HTTPS tunnel to the Node build were used for Round 2. Round 3 is tested locally and waits for a publish request.
- **AI extraction not live-tested:** no Gemini API key was available, so Round 2 public builds and Round 3 local checks used rules-only mode; AI quote verification is covered by mocked unit tests.
- **Round 2 review fixes (31 Dec 2026):** (1) deadline and budget evidence rules — cues, real calendar dates, past-date rejection, conflicts and a money guard; (2) money forms, product words, festival dates, “something like X” and Hindi hedges; (3) client questions stay in step with field edits; (4) Unclear/Missing fields use a draft input + Confirm, and label changes keep typed text; (5) grouped brief and a clean client-sendable Copy brief plus a full hand-off pack; (6) Deliverables checklist rebuilt as one row per deliverable; (7) quote-readiness verdict at the top, compact expandable field rows, the rules-only box reduced to one line, and a phones layout where the brief comes first and the request is collapsed; (8) request and review saved only in this browser with confirm-before-replace; (9) “Send on WhatsApp” and “Send email” for the top three current questions; (10) default model `gemini-3.5-flash-lite`, no `temperature`, and a 20-per-minute-per-IP limit on `/api/analyze` with the API key kept server-side.

## Round 3 improvements delivered

1. **Client Clarification Loop.** Question links carry open questions and confirmed lines in the URL hash. Clients need no sign-in, answer date and budget with structured inputs, and return a reply link. Each reply is quoted and rechecked; the reviewer accepts or rejects it. Optional history shows who changed a field and when.
2. **Multiple sources and conflict detection.** Up to 10 named text sources are analyzed together. `.txt`, `.pdf` and `.docx` files are parsed in the browser. WhatsApp messages are filtered by the selected client, and every evidence quote retains a source and page/paragraph/message location. Budget, deadline, page-count and wanted/refused feature conflicts become Unclear.
3. **Scope Guard.** The agreed brief is saved as version 1. A follow-up is classified into New, Changed or Contradicts, with unresolved sentences listed under Needs your review. The change request asks about price and delivery date. Approval creates version 2 and a change log while version 1 remains viewable. The classifier is conservative and supports one approved version 2 per brief.

## AI tools and reuse disclosure

- **AI coding assistant:** the implementation, tests, docs and report were built with an AI coding assistant (OpenCode) and reviewed/run by the team. No code was copied from other hackathon submissions.
- **Runtime AI:** an optional Gemini model call is part of the product itself (quote suggestions only). The known public deployments had no key configured, and the Round 3 local checks also ran rules-only.
- **Reuse:** no external UI templates or copied project code; open-source dependencies are listed in `package.json` and `package-lock.json`. The Round 1 concept, trust model and palette come from the team's own submitted Round 1 deck.
- **Data:** the 10 labelled evaluation requests and all example prompts were written by the team for this project; no real client data is included.

## Team

**TechVanta** — Arya Ray (AI Systems & Product Lead) · Soumili Dey (Frontend & Backend Lead)
