# BriefReady Round 3 notes

## What was built

Round 3 is on the `round3` branch. The work was committed in small steps:

- `f211ede` — Client Clarification Loop.
- `96d348a` — named multi-source analysis and conflict detection.
- `dc3637e` — Scope Guard approvals and version history.

The Client Clarification Loop creates no-sign-in question and reply links. Replies are shown beside current values and need an explicit accept or reject action.

Multi-source analysis accepts pasted text and `.txt`, `.pdf` and `.docx` files in the browser. WhatsApp export timestamps and system lines are removed, and only messages from the selected client are analyzed. Evidence carries its source and page, paragraph or message date. A labelled 10-document test fixture includes planted budget, deadline, page-count and feature conflicts.

Scope Guard records the current brief as version 1, checks follow-up text, and reports New, Changed and Contradicts items with quotes. Unclassified sentences go under **Needs your review** and block approval until the follow-up is edited and checked again. Approval creates version 2 with a change log; version 1 remains viewable. The change request has copy, WhatsApp and email actions.

## Checks run

Run on 2 January 2027 against this local branch:

- `npm run lint` — passed (`tsc --noEmit`).
- `npm test` — 121 tests passed in 9 files, including a 10-document conflict fixture and 15 labelled follow-ups.
- `npm run build` — passed; the app route is static and the analyze/health routes are available in the server build.
- `npm run build:static` — passed; GitHub Pages output was written to `out/`.
- `npm run test:e2e` — 17 browser tests passed against the local production build, including the B1, B2 and B3 flows and screenshot capture.

The production build used rules-only mode because no Gemini key was configured. The Gemini adapter is covered by mocked tests; no live Gemini call was made.

## Try it on a phone

The `gh-pages` URL is still the prior published build. To try the Round 3 branch on a phone before publishing:

1. On the computer, run `npm run dev -- --hostname 0.0.0.0` in this repository.
2. Find that computer's local IPv4 address with `ipconfig` on Windows.
3. Connect the phone to the same Wi-Fi and open `http://<computer-ip>:3000` in its browser.
4. Analyze a brief such as “We need a 5-page website with a contact form. The project budget is ₹40,000. Launch by 15 March 2027.”
5. In Scope Guard, mark it as agreed, paste “Can you also add a blog and deliver one week earlier?”, and check it. Blog appears as New; delivery is Changed and Unclear, with price and date reminders. Approve it to save version 2, then open version 1 to compare.

You can also add another pasted source or upload a `.txt`, selectable-text PDF or DOCX file to see source names and traceable evidence.

## Current limits

- Scanned PDFs without selectable text are not OCR'd.
- WhatsApp cleanup recognizes common export timestamps and system lines. Choose the correct client sender; only that sender's messages are included.
- Scope Guard uses deterministic patterns. Wording it cannot classify is listed for review, and one brief supports version 1 plus one approved version 2.
- `main` now has revert commit `c56439c`; its current tree matches pre-Part-A commit `0ded749`. Part A and B1, B2 and B3 remain on `round3`. `gh-pages` is still the prior published build and does not show these changes yet.
- No moderated usability study or live Gemini test was run.
