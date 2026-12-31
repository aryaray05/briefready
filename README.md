# BriefReady — by TechVanta

**Turn a vague client request into an evidence-backed brief, delivery checklist and ranked client questions — before you quote or start work.**

Built for **CodePulse Hackathon Round 2 — The Build**.

| | |
| --- | --- |
| **Live app — stable link (no sign-in)** | **https://aryaray05.github.io/briefready/** |
| **Full-stack server (temporary HTTPS tunnel)** | https://txlrme-ip-152-58-138-150-free.tunnelmole.net |
| **Source code** | https://github.com/aryaray05/briefready |
| **Round 2 project report (PDF)** | [`docs/BriefReady-Round2-Project-Report.pdf`](docs/BriefReady-Round2-Project-Report.pdf) |
| **Team** | TechVanta — Arya Ray (AI Systems & Product Lead), Soumili Dey (Frontend & Backend Lead) |

> **Two public links, same product.**
> - The **GitHub Pages link** is the permanent, no-sign-in mirror. It is a static export of this same app (`gh-pages` branch) where the identical rules engine and Evidence Guard run locally in the browser. It is rules-only: no request leaves the page and the server-side AI adapter is not connected.
> - The **tunnelmole link** is the Node production build of this repository, served from the project machine over a temporary public HTTPS tunnel. It exposes `POST /api/analyze` and `/api/health`, and is the link the API contract tests run against. It runs rules-only today because no Gemini key was available in the build environment.
>
> If either link is unavailable, run `npm install && npm run build && npm run start` and open `http://localhost:3000` — every feature works with no environment variables.

Also in `docs/`: [Round 2 submission answers](docs/ROUND2-SUBMISSION.md) · [How the static mirror was built](docs/static-mirror.md) · [Round 2 project report (PDF)](docs/BriefReady-Round2-Project-Report.pdf).

![BriefReady review workspace](docs/screenshots/04-review-evidence-highlight.png)

## What it does

Paste a client's message (up to 8,000 characters). BriefReady reads it and returns:

- **A draft brief with nine fields** — Deliverable, Pages & scope, Features, Content & assets, Design direction, Deadline, Budget, Definition of done, Audience & goal.
- **Three honest labels** — `Confirmed`, `Unclear`, `Missing`. Unresolved fields read **To be confirmed**; nothing is guessed. Any label can be overridden and any value edited, and changed fields are marked **Edited by you**.
- **A read-only mirror of the original request** beside the review, with flagged wording (`modern`, `simple and premium`, `maybe`, `ASAP`) highlighted. Clicking a quote in the brief highlights the exact source sentence — and clicking a flagged word highlights it too.
- **A delivery checklist** built from the brief, editable, tickable, with custom items. Edits in the brief flow into checklist lines automatically unless you have customised a line.
- **Ranked client questions** ordered by impact, with the top three marked **Ask first**. Questions are editable, removable or can be added by you.
- **Copy-ready hand-off** — copy the brief, the checklist, the questions or the full pack (with the original request quoted) in one click.

The whole workflow — **Paste → Inspect → Confirm → Edit → Ask** — works end-to-end with **no sign-in, no walkthrough and no server-side storage**.

### Screenshots

| Paste | Review & evidence |
| --- | --- |
| ![Landing](docs/screenshots/01-landing-desktop.png) | ![Evidence highlight](docs/screenshots/04-review-evidence-highlight.png) |
| **Checklist** | **Ranked questions** |
| ![Checklist](docs/screenshots/06-review-checklist.png) | ![Questions](docs/screenshots/07-review-questions.png) |
| **Mobile (390 px)** | **Mobile review** |
| ![Mobile landing](docs/screenshots/08-mobile-landing.png) | ![Mobile review](docs/screenshots/09-mobile-review.png) |

## The trust model: “The model suggests. Our code decides.”

An AI model is allowed to make one kind of suggestion: *this field may be mentioned in this exact quote*. It never sets a field's state or value.

1. **Verbatim only.** The optional Gemini layer returns `{ field, quote }` pairs as JSON. Any quote that is not an exact span of the original request is dropped and counted (`droppedQuotes`).
2. **Code reads the sentence.** The server expands the quote to the whole sentence and checks it for hedges (`maybe`, `might`, `thinking about`…), vague wording (`modern`, `premium`, `simple`…), negation and missing specifics.
3. **State rules.**
   - No supporting evidence → **Missing** (never guessed).
   - Evidence whose sentence is hedged, vague, negated or under-specified → **Unclear**.
   - Clean, specific, verbatim evidence → **Confirmed** — a deadline needs a real calendar date; a budget needs an actual currency amount.
4. **Rules are always on.** A deterministic rules engine scans the request for all nine fields, deadlines and vague/hedged wording, so the app still works fully if the model is unavailable or omits something.
5. **Fallback is visible.** Without a Gemini key, or if the model call fails or times out, the review shows a **Rules-only fallback** banner explaining why. Every quote shown is still a real span of the original request.
6. **The human has the last word.** Override any label or edit any value. Overrides are marked **Edited by you**, counted separately, and exported in the copied brief.

No API key is required to use or evaluate the app.

## Feature list (all working in this build)

**Input & analysis**
- Paste box with live character counter (10–8,000 characters), `Ctrl/⌘ + Enter` to analyse, four one-click example requests.
- Client-side validation, 35 s request timeout, in-flight guard against double submission, friendly error messages.
- Server route `POST /api/analyze` with Zod validation, `Cache-Control: no-store`, JSON error bodies and a simple in-memory rate limit of 20 analyses per minute per IP (HTTP 429 with a friendly message and `Retry-After`).
- Optional Gemini extraction via REST (`GEMINI_API_KEY`, default model `gemini-3.5-flash-lite`, no `temperature` override), 16 s timeout, friendly failure reasons, never required. The key is read only on the server (`lib/gemini.ts`, used by the API route) and is never exposed through a `NEXT_PUBLIC_` variable.
- Deterministic rules engine for nine fields, currency/amount parsing, calendar-date checks (rejects urgency words like “ASAP” and non-dates), hedge/vague/negation detection.
- Evidence Guard pipeline (quote verification → sentence check → code-decided state) and transparent stats (model items, verified quotes, dropped quotes, rule matches, time taken).

**Review workspace**
- Read-only original request panel with three flag styles (hedge, vague wording, no calendar date), legend, clickable flag chips and active-quote highlighting that scrolls inside the panel.
- Nine field cards with state badges, code-derived value, plain-language “Why”, evidence cards with in-context sentence, one-click source highlight, three-state override controls and reset-to-analysis.
- “Edited by you” markers and live Confirmed / Unclear / Missing counters.
- Delivery checklist: 9 auto-synced items, tick-off with progress bar, inline editable text, custom item add/remove, automatic resync unless edited or custom.
- Ranked client questions: score-based ordering, High/Medium/Low impact badges, top-three “Ask first” markers, editable text, reset, remove, add custom question.
- Copy brief, copy checklist, copy questions, copy full hand-off pack (brief + checklist + questions + quoted original request) with clipboard fallback and toast confirmation.
- Edit request without losing the current review (“Back to my review” when unchanged); “New request” resets everything.

**Accessibility & responsiveness**
- Semantic landmarks and headings, skip link, labelled controls, tablist with arrow/Home/End keys and `aria-selected`, live regions for status/toasts, visible focus rings, `aria-pressed` toggles, reduced-motion support, high-contrast dark palette.
- Responsive from 390 px mobile to wide desktop; source panel becomes a full-width card above the review on small screens; mobile header keeps edit, new-request and copy-pack actions.
- Inter + JetBrains Mono loaded from Google Fonts with system fallbacks (the layout still works if the font request is blocked), plus metadata, Open Graph/Twitter tags and favicon.

**Explicitly out of scope (as in the Round 1 plan)**
- Accounts, file uploads, payments, CRM/email integrations, auto-sending messages and brief history. Nothing is stored on the server; the current request and review are saved only in this browser (`localStorage`) so a reload keeps them.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript 7.1.2 |
| Styling | Tailwind CSS v4.3.5 (CSS-first `@theme` tokens), `class-variance-authority`, `tailwind-merge`, `clsx`; no component-library CLI |
| Validation | Zod 4.6.7 |
| AI (optional) | Gemini REST `generateContent` with structured JSON-only prompt; no SDK dependency |
| Icons | lucide-react 1.97.0 |
| Tests | Vitest 5.1.2 (analysis, Evidence Guard, labelled evaluation), Playwright 1.66.1 (browser E2E) |

### Architecture

```
Browser (Next.js client)
  └─ POST /api/analyze  { text }
        ├─ Zod validation (10..8000 chars) → 400 JSON on invalid input
        ├─ rate limit: 20 analyses / minute / IP → 429 JSON + Retry-After
        ├─ optional Gemini quote extraction (16s timeout; skipped without key)
        │     returns only [{ field, quote }]; state/value never trusted or used
        ├─ rules engine (lib/analyzer.ts): field patterns, dates, currency, hedges, vague terms
        ├─ Evidence Guard (lib/analyzer.ts): exact-span check → sentence check → code-decided state
        └─ ranked questions (weight × state × priority gaps) → JSON (no-store)
  └─ workspace state (lib/workspace.ts): editable fields, checklist sync, question edits, copy exporters
```

Key files: `app/api/analyze/route.ts` (API), `lib/analyzer.ts` (rules + Evidence Guard + question ranking), `lib/gemini.ts` (optional model adapter), `lib/patterns.ts`, `lib/values.ts`, `lib/workspace.ts`, `components/briefready-app.tsx` and the review/source/tab components.

### Run locally

```bash
npm install
npm run dev          # http://localhost:3000
# or a production build
npm run build && npm run start
```

Optional AI extraction (the app works without it):

```bash
# .env.local — server-side only; never prefix these with NEXT_PUBLIC_
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.5-flash-lite   # optional; this is the default
```

For the public links tested here, both deployments run **rules-only** because no Gemini key was available in the build environment. The Gemini path is covered with mocked tests; add a key on any Node host to enable it.

The `gh-pages` branch holds the static mirror. It is built from the same source with `output: 'export'` and `basePath: '/briefready'`; the only code difference is that `handleAnalyze` calls the same `analyzeRequest()` locally instead of `POST /api/analyze`, and shows a banner explaining that AI extraction is not connected in the static mirror.

### Tests

```bash
npm run lint         # tsc --noEmit
npm test             # vitest run  (10 tests)
npm run test:e2e     # Playwright against the local production build (needs Google Chrome)
E2E_BASE_URL=https://your-deployment-url npm run test:e2e   # browser E2E against a live server URL
# static mirror (no API route there, so skip the API contract test):
E2E_BASE_URL=https://aryaray05.github.io/briefready/ npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts --grep-invert "API contract"
```

Latest real results (30 Dec 2026):

| Check | Result |
| --- | --- |
| `tsc --noEmit` | pass |
| `next build` | pass (`/` static, `/api/analyze` + `/api/health` dynamic) |
| Vitest | **10/10 tests pass** |
| Labelled evaluation set (`reports/evaluation.json`) | **10 requests, 44/44 expected gaps turned into ranked questions (100%), top-3 order matches expectations for all 10** |
| Playwright browser E2E — local production build | **5/5 pass** (4 functional + 1 screenshot capture), 27.4 s |
| Playwright browser E2E — full-stack server over public HTTPS tunnel, fresh browser contexts | **4/4 functional tests pass**, 32.9 s |
| Playwright browser E2E — GitHub Pages mirror, fresh browser contexts | **3/3 functional tests pass** (core workflow, hedged request, mobile), 11.8 s |

What the automated tests actually check:
- **Evidence Guard oracle**: every piece of evidence is an exact span of the original request; nothing hedged, vague or without a real date/amount is ever `Confirmed`; unresolved fields carry no confirmed evidence.
- **Model distrust**: a fabricated model quote is dropped; a model-proposed state/value is ignored; a hedged model quote becomes `Unclear`.
- **Labelled dataset**: 10 hand-labelled requests covering hedged payments, clear store, fitness MVP, estimated budget, exclusions, vague style and fully specified requests — expected state for all nine fields, expected gaps, and expected top-3 question order.
- **Browser workflow**: example chip → analyze → evidence highlight → flag chips → label override/value edit/reset → checklist sync, tick and custom item → question order, edit and add → clipboard contents for brief/checklist/questions/pack → edit request/back → new request reset.
- **API contract**: health check, 400s for short/long/wrong-type/malformed bodies, `no-store` header, verbatim evidence spans, `To be confirmed` placeholders.
- **Mobile 390 px**: no horizontal overflow, quote highlighting, copy pack, checklist edit and header edit action.
- **Same flows on both public links**: the GitHub Pages mirror passes the core workflow, hedged-request and mobile tests; the tunnel server additionally passes the API contract test.

Not yet measured: the Round 1 target “4 of 5 testers finish without help” is a **usability target**, not a result — no moderated user test has been run yet. That remains open and is not claimed as achieved.

## Changes from the Round 1 plan

- **Built as planned:** Next.js + TypeScript + Tailwind, optional Gemini structured extraction, deterministic rules fallback, nine fields, three-state labels, read-only source mirror, Evidence Guard, ranked questions, editable checklist and questions, copy hand-off, no sign-in, no database.
- **UI components:** instead of generating shadcn/ui components via CLI, we wrote small accessible Tailwind primitives in `components/ui/` using `cva` — fewer dependencies and full control of the theme and keyboard behaviour.
- **Two small additions during the build:** custom checklist items/questions, and an “Edit request” mode that keeps your current edits while you revise the wording and re-analyse.
- **Gemini adapter:** implemented as a direct REST call with a strict JSON-only prompt and robust fallback reasons rather than via an SDK.
- **Hosting:** the plan named Vercel-style server deployment. The code is ready for it (no database, one optional env var), but no managed-hosting account was available in the build environment. Instead there are two public links: a **permanent GitHub Pages mirror** (static export, analyzer runs in-browser, rules-only) and a **temporary HTTPS tunnel** to the Node production build on the build machine (real `/api/analyze` route). If the tunnel is down, the Pages mirror still works and the repo runs locally with two commands.
- **AI extraction not live-tested:** no Gemini API key was available, so both public links demonstrate the rules-only path; AI quote verification is verified through mocked unit tests only.

## Three major improvements planned for Round 3

1. **Client Clarification Loop — from ranked questions to confirmed answers.**
   Turn the question list into a shareable, no-sign-in client review link. The client answers the ranked questions (or edits a field); each answer arrives back as a new quoted source, Evidence Guard re-checks it, and the field can only move to Confirmed when the reply is specific (real date, real budget). Brief history and an audit trail of client vs freelancer edits are stored only when the freelancer opts in. *Why it matters:* it closes the loop between finding gaps and resolving them, cutting the back-and-forth. *Success measure:* on 10 seeded reviews, ≥80% of shared reviews receive at least one resolved gap, and no vague client reply is promoted to Confirmed.
2. **Multi-source ingestion with conflict detection.**
   Accept an email thread, chat export, PDF/DOCX proposal or statement of work alongside the original request. Each fact keeps its document, page/paragraph and verbatim quote. When two sources disagree (for example a $4,500 budget in an email and $6,000 in call notes), BriefReady marks the field **Unclear — conflicting sources** and generates a question quoting both sides instead of silently picking one. *Why it matters:* real client requirements live across several messages, and contradictions are where quotes go wrong. *Success measure:* detect every planted conflict across a 10-document labelled set and keep every quote traceable to its source location.
3. **Scope Guard — change-order checks against the confirmed brief.**
   After a brief is confirmed, paste any follow-up client message. BriefReady diffs it against the confirmed baseline, shows what is new, changed or contradictory, flags impact on budget, deadline and features, and drafts a change-order question (or an updated brief version) for the freelancer to approve. *Why it matters:* scope creep is the costly failure after the brief is signed off. *Success measure:* on 15 simulated follow-up messages, catch every planted scope change, flag every budget/deadline conflict, and produce zero false “no change” results on changed scope.

## AI tools and reuse disclosure

- **AI coding assistant:** the implementation, tests, docs and report were built with an AI coding assistant (OpenCode) and reviewed/run by the team. No code was copied from other hackathon submissions.
- **Runtime AI:** an optional Gemini model call is part of the product itself (quote suggestions only). The live deployment currently has no key configured, so it runs rules-only.
- **Reuse:** no external UI templates or copied project code; open-source dependencies are listed in `package.json` and `package-lock.json`. The Round 1 concept, trust model and palette come from the team's own submitted Round 1 deck.
- **Data:** the 10 labelled evaluation requests and all example prompts were written by the team for this project; no real client data is included.

## Team

**TechVanta** — Arya Ray (AI Systems & Product Lead) · Soumili Dey (Frontend & Backend Lead)
