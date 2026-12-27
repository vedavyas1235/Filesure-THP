# FileSure — A Company’s Story

An interactive corporate filings storyteller designed for Chartered Accountants, lawyers, and business owners. It turns raw, inconsistent corporate registry filings (`filings.json`) into a clear, verifiable 1-minute executive brief, year-by-year narrative, financial trajectory chart, and transparent data integrity audit.

## Key Capabilities

- **1-Minute Executive Brief**: Summarizes founding, latest revenue and net profit, capital/debt raised, board composition, and data health at a glance.
- **Revenue & Profit Visualization**: Interactive SVG chart (with `Revenue & Profit` and `Profit / Loss Focus` modes) formatted in Indian Rupees (`en-IN` Lakhs / Crores / Auto).
- **Year-by-Year Story Timeline**: Maps every filing into Indian Financial Years (April – March), showing leadership transitions, equity raises, loans, and financial results.
- **Data Integrity Audit (Hidden Problems Detected & Handled)**:
  1. **Mixed Monetary Units** (`rupees`, `lakhs`, `crores`) normalized to a common base.
  2. **Probable Unit Mislabeling (`S1239`, FY 2023–24)**: Flags `8.91 lakhs` as a likely `crores` typo (`₹8.91 Cr`) based on trajectory and profit margin consistency (~8.6%), with a one-click toggle to compare *Normalized* vs *Literal As-Filed*.
  3. **Duplicate Filing & Mixed Date Format (`S1081`)**: Parses both `DD/MM/YYYY` (`29/10/2019`) and ISO `YYYY-MM-DD`, deduplicating identical records so FY 2018–19 is never double-counted.
  4. **Revised Accounts (`S1166` → `S1171`, FY 2021–22)**: Marks the Dec 2022 revised filing as authoritative while preserving the superseded filing and delta (`+₹10.00 L` revenue, `-₹1.70 L` profit).
  5. **Missing Financial Year (`FY 2020–21`) & Incomplete Annual Returns**: Explicitly displays the missing accounts slot on both the chart and timeline instead of hiding the gap.
  6. **Loan Chronology Conflict (`S1102` vs `S1190`)**: Flags `Loan repaid` dated `2019-06-30` occurring 7 months before `Loan registered` on `2020-01-20` (despite `S1190` sitting in the 2022–23 ID range) as **Disputed / Unverified** rather than guessing a replacement date.
  7. **Out-of-Order JSON Records**: Sorts deterministically by parsed filing date rather than raw array order.
- **Edge-Case Resilience**: Includes a built-in **Test / Load JSON** drawer with presets for *Empty Input*, *0 Filings*, *Malformed JSON*, *Wrong Root Type*, and *Very Long Stress Tests* (13 years, long titles, 40+ filings).
- **Grounded AI Analyst & Voice Mode**: Interactive assistant powered by `nvidia/nemotron-3.5-super-vl:free` (with a live **Thinking ON/OFF** toggle and latency timing) plus **Voice Mode** via `inworld/inworld-tts-2-flash-realtime:free` WebSocket streaming (with HeyGen Turbo and browser speech fallbacks). API keys stay server-side in `.env` (via the Vite proxy locally or `/api/chat` on Vercel).

---

## Project Architecture & Walkthrough Notes

### 1. What I Built
- **1-Minute Executive Brief & 4 KPI Cards** (`src/components/ExecutiveBrief.tsx`):
  - Opens directly onto a plain-English narrative summarizing the company’s lifecycle, founders (with proper Oxford-comma formatting), growth multiple, equity raised, and active data caveats—plus a compact Governance card (Incorporation date and Current Board).
  - Four KPI cards surface **Latest Revenue** (with YoY %), **Latest Net Profit / Loss** (with margin %), **Capital & Debt** (highlighting disputed loans), and **Data Integrity Audit** (clickable breakdown of critical/warning/info findings that jumps straight to `#audit`).
- **Revenue & Profit Chart** (`src/components/FinancialChartSection.tsx`):
  - Responsive SVG chart supporting Indian currency formatting (`Auto` / `Cr` / `Lakhs` via `en-IN`), **`Revenue & Profit`** vs **`Profit / Loss Focus`** modes (so early losses like `-₹3.10 L` and `-₹22.60 L` stay readable alongside `₹11.25 Cr` revenue), a dynamic **`Unit Fix`** toggle, hover/tap year inspection, mouse-wheel horizontal panning (`wheel` listener on hover), and a full-monitor **`Enlarge`** modal.
  - Adapts into a full table on desktop and stacked cards on mobile.
- **Year-by-Year Timeline & Data Audit** (`src/components/StoryTimeline.tsx`, `src/components/DataAuditSection.tsx`):
  - Groups all filings by Indian Financial Year (April–March), explicitly preserving missing years (`FY 2020–21`) and board transitions (`Arvind Rao` → `Farah Khan`), with expandable per-year filing rows and pagination for multi-decade datasets.
  - Audit cards categorize every detected issue (`Critical`, `Warning`, `Info`) with **What we found**, **How we handled it**, raw evidence, and a dedicated **Loan Reconciliation** callout.
- **Complete Filing Ledger & Test JSON Drawer** (`src/components/FilingsLedger.tsx`, `src/components/JsonTesterDrawer.tsx`):
  - Searchable by ID, form, year, director, lender, or note; filterable by **`All`**, **`Clean`**, and **`Flagged`** (including `UNIT FIX` badges); and sortable by **`Oldest First ↑`** or **`Latest First ↓`**.
  - Built-in **Test JSON** slide-over accepts pasted JSON or `.json` uploads plus 1-click presets (`Tarangini (Default)`, `Empty Input`, `0 Filings Array`, `Wrong: Syntax Error`, `Wrong: Array Root`, and `Very Long (13 yrs, 40+ rows)`).
- **Ask FileSure (Grounded AI + Hands-Free Voice)** (`src/components/AiAnalystDrawer.tsx`, `src/utils/aiGrounding.ts`, `src/utils/voicePlayer.ts`):
  - Answers follow-up questions strictly from the active parsed company snapshot, rendering Markdown tables as aligned HTML `<table>` elements.
  - **Voice Mode** runs a continuous hands-free loop (`Listening → Replying → Speaking → Auto-listening`) and collapses into a compact floating pill with a live spoken caption bubble when minimized so users can keep browsing the charts while talking.

### 2. How the Parts Connect (Trace 1 Example)
- **Single deterministic pipeline**:
  - Raw JSON enters `parseCompanyFilings()` in `src/utils/filingsParser.ts`, which validates structure, parses mixed ISO and `DD/MM/YYYY` dates, coerces stringified numbers (`toFiniteNumber()`), normalizes `rupees` / `lakhs` / `crores` to INR Lakhs (`convertToLakhs()`), deduplicates identical filings, resolves revised restatements, builds continuous FY slots, and emits `DataIssue[]`, `YearFinancials[]`, `StoryChapter[]`, `LoanSummary[]`, and `NormalizedFiling[]`.
  - That single `CompanyParseResult` object feeds the **Executive Brief**, **Chart**, **Timeline**, **Data Audit**, **Filing Ledger**, and **`buildCompanySystemPrompt()`** for **Ask FileSure**—so every view stays 100% consistent even when custom JSON is loaded.
- **Tracing `S1239` (FY 2023–24) end-to-end**:
  1. `S1239` arrives in `filings.json` with `unit: "lakhs"`, `revenue: 8.91`, `profit: 0.77` sitting between `₹6.38 Cr` (`2022–23`) and `₹11.25 Cr` (`2024–25`).
  2. `parseCompanyFilings()` detects the `>90%` drop followed by a `>100×` rebound while profit margin remains consistent (`8.6%` vs `8.5%` and `9.1%`), stores both `rawRevenueLakhs` (`8.91`) and `normalizedRevenueLakhs` (`891`), marks `S1239` as `status: 'flagged'` + `hasUnitFix: true`, and emits a `Critical` audit issue.
  3. The **Chart** renders the normalized `₹8.91 Cr` bar with an amber dashed `UNIT FIX` outline and exposes a live **`FY 2023-24 Unit Fix: ON / OFF`** toggle; flipping it updates the **KPI cards**, **Chart**, **Table**, and **Timeline** narrative simultaneously.
  4. The **Ledger** displays `FLAGGED` + `UNIT FIX` on `S1239`, and **Ask FileSure** receives both the raw and normalized values in its system prompt so it can explain the discrepancy accurately.
- **Automated & edge-case checks**:
  - **16 Vitest unit tests** (`src/utils/filingsParser.test.ts` and `src/utils/aiGrounding.test.ts`) verify date validation, deduplication, revisions, unit-anomaly detection, loan conflicts, stringified numbers (`"612.4"`), `null` values, single-year/zero-revenue math (`—` instead of `NaN`/`Infinity`), and malformed JSON errors (`{}`, `{"filings": null}`, syntax errors).

### 3. Decisions Made
- **Deterministic code over AI for core math**: All financial normalization, YoY %, profit margins, deduplication, and anomaly detection run deterministically in TypeScript (`filingsParser.ts`)—instant, offline-safe, and free from LLM arithmetic hallucinations. AI is reserved strictly for conversational follow-ups via `Ask FileSure`.
- **Flag transparently instead of silently mutating**: Rather than quietly overwriting regulatory data, `S1239` gets a reversible **`Unit Fix`** toggle (`Normalized` vs `As-Filed`), and `S1190` (`Loan repaid` dated `2019-06-30`, before `S1102` `Loan registered` on `2020-01-20`) is flagged **`Disputed / Verify Date`** instead of guessing a replacement year.
- **One responsive codebase + secure serverless proxy**: Chose a single responsive UI (`md:` desktop tables switching to mobile cards) rather than maintaining a separate mobile UI, and built a local Vite middleware (`server/openrouterProxy.mjs`) plus Vercel Serverless Functions (`api/chat.js`, `api/tts.js`) so `OPENROUTER_API_KEY` stays in server environment variables and never ships in browser JavaScript.

### 4. How I Steered the AI
- **Benchmarked models before committing**: Measured `nvidia/nemotron-3.5-super-vl:free` with reasoning ON (`13.29s`, `765` thinking tokens) vs OFF (`3.80s`), and benchmarked three free TTS models on the same 6-line prompt—choosing `inworld/inworld-tts-2-flash-realtime:free` (`~419ms` warm first audio, `2.3s` total) over `inworld-tts-2-realtime:free` (`7.2s`) and `heygen/heygen-voice-1-turbo:free` (`4.03s` per HTTP request).
- **Removed technical clutter from the user UI**: After testing the initial assistant drawer, stripped out raw model names, thinking toggles/token counters, and manual API-key inputs—turning Voice Mode into a compact floating pill (`~177 × 44 px`) with a small spoken caption pop-up when minimized.
- **Refined responsive scaling & mobile density**: Steered the layout to stay compact at `max-w-5xl` for smaller datasets, expand dynamically up to `max-w-[1440px]` (with 3-column audit cards) for large 30+ year payloads, and tighten mobile KPIs and audit filters into balanced `2×2` grids with bottom footer clearance above the floating launcher.

### 5. What AI Got Wrong & How I Fixed It
- **Hardcoded Tarangini leaks**: Testing a separate 34-year stress dataset (*Kaveri Precision Engineering*) exposed hardcoded Tarangini strings in the initial AI-generated code (`FY 2020-21` in the hero brief, `FY24 Unit Fix` on the chart button, `"5×"` / `"2.2×"` / `"Crossing ₹6 Cr"` in timeline headlines, `S1171` inside audit cards, and IEEE-754 float noise like `509.99999999999994L`) → replaced all of them with dynamic calculations from `data`, rounded `convertToLakhs()` cleanly, and added a regression test asserting zero Tarangini leaks on non-Tarangini companies.
- **34-year chart squishing & scrolling**: On 34-year data, the initial `w-full` SVG shrank bars into thin needles instead of scrolling horizontally → locked full bar widths (`svgWidth` px) inside an `overflow-x-auto` container, added a non-passive `wheel` listener for horizontal mouse-wheel scrolling on hover, and built the full-monitor **`Enlarge`** modal.
- **Chat table formatting & JSON edge cases**: Assistant responses containing Markdown tables initially rendered raw `|` pipes, stringified numeric inputs (like `"612.4"`) were rejected, and stale controls remained visible on syntax-error screens → wrote an inline Markdown-to-HTML `<table>` renderer, added `toFiniteNumber()` coercion, and hid inactive nav/unit/assistant controls whenever `state !== 'ok'`.

## Local Development

```bash
npm install
npm run dev
npm test
npm run build
```
