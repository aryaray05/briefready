# CodePulse Hackathon Round 2 — The Build

**Project:** BriefReady — turn a vague client request into an evidence-backed brief, delivery checklist and ranked client questions before you quote or start work.
**Team:** TechVanta — Arya Ray (AI Systems & Product Lead), Soumili Dey (Frontend & Backend Lead)
**Submitted:** 30 December 2026

Copy-paste answers for the Round 2 submission form are below. Every number and claim here was measured on 30 Dec 2026; targets are labelled as targets.

---

## 1. Public links

| Item | Link |
| --- | --- |
| **Live app (stable, no sign-in)** | **https://aryaray05.github.io/briefready/** |
| **Live full-stack server (temporary HTTPS tunnel, no sign-in)** | https://txlrme-ip-152-58-138-150-free.tunnelmole.net |
| **Public repository** | https://github.com/aryaray05/briefready |
| **Round 2 project report (PDF, repo)** | https://github.com/aryaray05/briefready/blob/main/docs/BriefReady-Round2-Project-Report.pdf |
| **Round 2 project report (PDF, direct)** | https://raw.githubusercontent.com/aryaray05/briefready/main/docs/BriefReady-Round2-Project-Report.pdf |

**Two links, same product:**

- **GitHub Pages** is the permanent, no-sign-in mirror. It is a static export of the same app; the identical rules engine and Evidence Guard run locally in the browser. It is rules-only and no request leaves the page.
- **Tunnelmole** is a Node production build of the repository served from the project machine over a temporary public HTTPS tunnel. It exposes `POST /api/analyze` and `GET /api/health`, and is the link the API contract tests ran against. It runs rules-only because no Gemini key was available in the build environment. **It stops working if the tunnel process or machine stops.**

Both links were opened in fresh browser contexts (no cookies, no sign-in) and tested with Playwright. If either link is down, `npm install && npm run build && npm run start` runs the full app at `http://localhost:3000` with no environment variables.

---

## 2. What we built (working end-to-end, not a prototype deck)

BriefReady is a working web app. Paste a client message (10–8,000 characters), press **Draft my brief**, and the app runs the whole workflow **Paste → Inspect → Confirm → Edit → Ask** with no sign-in, no walkthrough and no server-side storage.

- **Draft brief with nine fields** — Deliverable, Pages & scope, Features, Content & assets, Design direction, Deadline, Budget, Definition of done, Audience & goal. Each card shows a state badge, a plain-language “Why”, and evidence cards with the quote and its full in-context sentence.
- **Three honest labels** — `Confirmed`, `Unclear`, `Missing`. Unresolved fields read **To be confirmed**; nothing is guessed. A deadline is only Confirmed with a real calendar date, and a budget only with an actual currency amount.
- **Evidence Guard** — every quote shown is an exact span of the original request; clicking it highlights the source sentence in the read-only source panel.
- **Flagged vague wording** — hedges (`maybe`, `might`), vague terms (`modern`, `simple and premium`, `premium`, `clean`) and date-free urgency (`ASAP`) are highlighted in the source, with a legend and clickable chips.
- **Fully editable with provenance** — override any label (Confirmed / Unclear / Missing), edit any value, reset a field to analysis. Changed fields are marked **Edited by you** and counted separately; live Confirmed / Unclear / Missing counters stay honest.
- **Delivery checklist** — generated from the nine fields, tickable with a progress bar, inline-editable, custom items, and auto-synced from upstream brief edits unless you customised the line.
- **Ranked client questions** — ordered by field weight × gap with High / Medium / Low impact badges; the top three are marked **Ask first**. Questions can be edited, removed, reset or added, and unresolved fields link to their question.
- **Copy hand-off** — copy the brief, checklist, questions or full pack (including the original request quoted) in one click, with clipboard fallback and toast confirmation.
- **Edit request / New request** — reword the request without losing your current review, or start fresh; nothing auto-sends.
- **Responsive and keyboard-accessible** — works at 390 px with no horizontal overflow; tablist supports arrow / Home / End keys; skip link, labelled controls, live regions, visible focus rings, reduced-motion support.
- **Four one-click example requests**, including a deliberately hedged one.

**Out of scope by design (as in Round 1):** accounts, file uploads, payments, CRM/email integrations, auto-sending messages, saved history.

---

## 3. Technology and implementation details

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router), React 19.3.1, TypeScript 7.1.2 |
| Styling | Tailwind CSS v4.3.5 (CSS-first `@theme` tokens), `class-variance-authority`, `tailwind-merge`, `clsx`; small in-repo accessible components instead of a component-library CLI |
| Validation | Zod 4.6.7 |
| AI (optional) | Gemini REST `generateContent` with a JSON-only structured prompt; no SDK dependency; 16 s timeout |
| Icons | lucide-react 1.97.0 |
| Tests | Vitest 5.1.2, Playwright 1.66.1 (system Chrome) |

**Architecture**

```
Browser (Next.js App Router client)
  └─ POST /api/analyze  { text }
        ├─ Zod validation (10..8000 chars) → 400 JSON on invalid input
        ├─ optional Gemini quote extraction (16 s timeout; skipped without a key)
        │     returns only [{ field, quote }]; state/value never trusted or used
        ├─ rules engine (lib/analyzer.ts): field patterns, dates, currency, hedges, vague terms
        ├─ Evidence Guard (lib/analyzer.ts): exact-span check → sentence check → code-decided state
        └─ ranked questions → JSON (Cache-Control: no-store)
  └─ workspace state (lib/workspace.ts): editable fields, checklist sync, question edits, copy exporters
```

**Trust model — “The model suggests. Our code decides.”**

1. The optional Gemini layer may only return `{ field, quote }` pairs. Any quote that is not an exact span of the original request is dropped and counted.
2. Code expands the quote to the whole sentence and checks it for hedges, vague wording, negation and missing specifics.
3. State is decided in code: no evidence → Missing (never guessed); hedged / vague / negated / under-specified evidence → Unclear; clean, specific, verbatim evidence → Confirmed. Deadlines need a real calendar date; budgets need a real currency amount.
4. Deterministic rules always run underneath, so nothing is lost if the model is unavailable or omits a field.
5. Without a key, or if the call fails or times out, a visible **Rules-only fallback** banner explains why.
6. The user can override anything; overrides are marked **Edited by you** and exported that way.

**Repository layout**

- `app/api/analyze/route.ts`, `app/api/health/route.ts` — API routes
- `lib/analyzer.ts`, `lib/gemini.ts`, `lib/patterns.ts`, `lib/values.ts`, `lib/workspace.ts` — engine, optional model adapter, workspace/export logic
- `components/briefready-app.tsx`, `review-workspace.tsx`, `brief-tab.tsx`, `checklist-tab.tsx`, `questions-tab.tsx`, `paste-screen.tsx`, `source-panel.tsx` — UI
- `tests/analyzer.test.ts`, `tests/labelled-requests.ts`, `tests/e2e/*.spec.ts`, `reports/evaluation.json` — verification
- `docs/static-mirror.md` — exactly how the permanent GitHub Pages mirror was built and what differs
- `docs/BriefReady-Round2-Project-Report.pdf` — 14-slide project report

**Static mirror:** the `gh-pages` branch is a static export of the same source (`output: 'export'`, `basePath: '/briefready'`). The only code difference is that `handleAnalyze` calls the same `analyzeRequest()` in-browser instead of `POST /api/analyze`, and says so in its fallback banner. Full details in [`docs/static-mirror.md`](static-mirror.md).

---

## 4. Real test results (measured 30 December 2026)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | **pass** |
| `next build` | **pass** (`/` static, `/api/analyze` + `/api/health` dynamic) |
| Vitest (`npm test`) | **10 / 10 tests pass** |
| Labelled evaluation set, 10 requests × 9 fields | **44 / 44 expected gaps turned into ranked questions (100%)**; **top-3 question order matches expectations for 10 / 10** |
| Playwright browser E2E — local production build | **5 / 5 pass** (4 functional + 1 screenshot utility), 27.4 s |
| Playwright browser E2E — full-stack server over the public HTTPS tunnel, fresh browser contexts | **4 / 4 functional tests pass** (desktop core workflow, hedged request, API contract, mobile 390 px), 32.9 s |
| Playwright browser E2E — GitHub Pages mirror, fresh browser contexts | **3 / 3 functional tests pass** (core workflow, hedged request, mobile 390 px), 11.8 s |

What the tests cover: Evidence Guard oracle (exact spans, no hedged/vague/unsupported field ever Confirmed), model distrust (fabricated quote dropped, model-proposed state ignored, hedged quote → Unclear), the 10-request labelled dataset, the full browser workflow including clipboard contents, API contract (400s for short/long/wrong-type/malformed bodies, `no-store`, verbatim evidence), and mobile 390 px overflow checks.

**Reproduce**

```bash
npm install
npm run lint          # tsc --noEmit
npm test              # Vitest, 10 tests
npm run build
npm run test:e2e      # Playwright against the local production build (needs Chrome)

# against a live server URL
E2E_BASE_URL=https://txlrme-ip-152-58-138-150-free.tunnelmole.net npm run test:e2e

# against the static mirror (skip the API contract test — no server route there)
E2E_BASE_URL=https://aryaray05.github.io/briefready/ npx playwright test tests/e2e/briefready.spec.ts tests/e2e/mobile.spec.ts --grep-invert "API contract"
```

---

## 5. Changes from the Round 1 plan (honest)

**Stayed the same:** Next.js + TypeScript + Tailwind; optional Gemini structured quote extraction; deterministic rules fallback; nine fields; Confirmed / Unclear / Missing with source quotes; unresolved = “To be confirmed”; read-only source mirror; Evidence Guard; ranked questions; editable checklist and questions; copy hand-off; no sign-in, no database, request and review saved only in this browser (`localStorage`); out-of-scope list unchanged.

**Changed or adapted:**

- **UI components:** small in-repo accessible Tailwind primitives with `cva` instead of generating shadcn/ui components via CLI — fewer dependencies and full control of theme and keyboard behaviour.
- **Gemini adapter:** direct REST call with a strict JSON-only prompt, 16 s timeout and friendly fallback reasons, instead of an SDK dependency.
- **Two small additions:** an “Edit request” mode that keeps your current review while you reword, and custom checklist items / questions.
- **Hosting:** the plan named Vercel-style server deployment. No managed-hosting account was available in the build environment, so we shipped **two public paths**: a permanent GitHub Pages static mirror (rules engine in-browser) and a temporary HTTPS tunnel to the full Node production build. The repository is server-ready and runs locally with two commands.
- **AI path not live-tested:** no Gemini API key was available. Both public links run the rules-only fallback and say so; the Gemini verification path is covered by mocked unit tests only.

---

## 6. Three major improvements planned for Round 3

These are new product capabilities, not cosmetic changes. Each has an explicit success measure.

1. **Client Clarification Loop — from ranked questions to confirmed answers.**
   Turn the question list into a shareable, no-sign-in client review link. The client answers the ranked questions (or edits a field); each reply comes back as a new quoted source, Evidence Guard re-checks it, and a field only moves to Confirmed when the reply is specific (real date, real budget). History and an audit trail of client vs freelancer edits are stored only when the freelancer opts in.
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
- **Heuristic rules, not perfect comprehension.** Complex or unusual phrasing can be mislabelled, which is why every label shows its quote, the source stays read-only and any label can be overridden.
- **Accessibility is a target.** Automated 390 px mobile and form-interaction checks pass; a full manual WCAG 2.2 AA audit with assistive technology, including screen readers, is still to do — no certification is claimed.
- **Out of scope by design:** accounts, file uploads, payments, CRM/email integrations, auto-send and saved history.
