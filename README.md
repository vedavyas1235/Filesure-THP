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

## Local Development

```bash
npm install
npm run dev
npm test
npm run build
```
