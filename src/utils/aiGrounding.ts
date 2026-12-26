import { CompanyParseResult } from '../types/filings';
import {
  DisplayUnit,
  formatDisplayDate,
  formatExactRupees,
  formatIndianLakhs,
  formatPercent,
} from './formatters';

export interface PromptBuildOptions {
  fixUnitAnomaly: boolean;
  displayUnit: DisplayUnit;
  voiceOptimized?: boolean;
}

/**
 * Builds a grounded system prompt for the FileSure AI Analyst from the active parsed company data.
 * Keeping this dynamic ensures the assistant answers accurately even when custom/edge-case JSON is loaded.
 */
export function buildCompanySystemPrompt(
  data: CompanyParseResult,
  options: PromptBuildOptions
): string {
  if (data.state !== 'ok') {
    return [
      'You are the FileSure Corporate Filings AI Analyst.',
      `Currently, the loaded filings payload is in "${data.state}" state (${data.errorTitle ?? 'No valid filings'}).`,
      `Details: ${data.errorMessage ?? 'No valid company data is loaded.'}`,
      'Explain clearly to the user why no company financials are available yet and suggest loading or fixing the JSON via the Test / Load JSON panel.',
    ].join('\n');
  }

  const lines: string[] = [];

  lines.push(
    'You are FileSure AI Analyst, a sharp, trustworthy corporate filings assistant built for Indian Chartered Accountants (CAs), lawyers, and business owners.',
    'Answer ONLY from the verified company filings context below. Never invent numbers, dates, or filings.',
    'Always cite relevant filing IDs (e.g., S1081, S1171, S1190, S1239) and Indian Financial Years (FY).',
    'Format Indian currency naturally in Lakhs and Crores.',
    'When asked about missing or conflicting records (such as missing FY 2020-21 accounts or the disputed Sample Bank loan repayment date), explicitly state the gap/contradiction and how our audit handled it.',
    options.voiceOptimized
      ? 'VOICE MODE ACTIVE: Keep replies crisp (3 to 5 short sentences), conversational, and easy to speak aloud. Avoid markdown tables, asterisks, or bullet symbols.'
      : 'Keep responses concise, structured, and easy for a busy founder or CA to scan in seconds.',
    '',
    '=== COMPANY SNAPSHOT ===',
    `Company: ${data.companyName}`,
    `Source Note: ${data.sourceNote ?? 'None'}`,
    `Incorporated: ${data.incorporationDateISO ? formatDisplayDate(data.incorporationDateISO) : 'Not recorded'}`,
    `Founders: ${data.founders.length ? data.founders.join(', ') : 'Not listed'}`,
    `Current Directors: ${data.currentDirectors.length ? data.currentDirectors.join(', ') : 'Not listed'}`,
    `Initial Capital: ${formatIndianLakhs(data.initialCapitalLakhs, 'auto')}`,
    `Fresh Equity Raised: ${formatIndianLakhs(data.totalEquityRaisedLakhs, 'auto')}`,
    `Latest Shareholders: ${data.latestShareholders ?? 'Not recorded'}`,
    `Raw Filings Count: ${data.rawCount} | Active Clean Filings: ${data.cleanCount}`,
    `Current UI Setting: FY24 Unit Fix is ${options.fixUnitAnomaly ? 'ON (normalized to crores)' : 'OFF (literal raw lakhs)'}.`,
    '',
    '=== YEAR-BY-YEAR FINANCIALS ==='
  );

  for (const yr of data.years) {
    if (yr.isMissingAccounts) {
      lines.push(`- FY ${yr.financialYear}: MISSING ACCOUNTS (no revenue/profit filed).`);
      continue;
    }
    const rev = yr.normalizedRevenueLakhs;
    const prof = yr.normalizedProfitLakhs;
    const margin =
      rev && prof !== null && rev > 0 ? formatPercent((prof / rev) * 100) : 'N/A';

    let extra = '';
    if (yr.isRevised) {
      extra += ` [REVISED by ${yr.authoritativeFilingId}, supersedes ${yr.supersededFilingId}; delta Rev ${formatIndianLakhs(yr.revisionDeltaRevenueLakhs, 'lakhs', { signed: true })}, Profit ${formatIndianLakhs(yr.revisionDeltaProfitLakhs, 'lakhs', { signed: true })}]`;
    }
    if (yr.hasUnitAnomaly) {
      extra += ` [UNIT ANOMALY on ${yr.authoritativeFilingId}: filed literally as ${yr.rawRevenueLakhs} L rev / ${yr.rawProfitLakhs} L profit, normalized to ${formatIndianLakhs(rev, 'crores')} rev / ${formatIndianLakhs(prof, 'lakhs')} profit]`;
    }

    lines.push(
      `- FY ${yr.financialYear} (${yr.authoritativeFilingId}, filed ${formatDisplayDate(yr.filedDateISO)}, raw unit: ${yr.originalUnit ?? 'unknown'}): Revenue ${formatIndianLakhs(rev, 'auto')}, Profit/Loss ${formatIndianLakhs(prof, 'auto')}, Margin ${margin}${extra}`
    );
  }

  lines.push('', '=== KEY EVENTS & MILESTONES BY YEAR ===');
  for (const ch of data.chapters) {
    lines.push(`- FY ${ch.financialYear} (${ch.headline}): ${ch.summary} [Board at year-end: ${ch.directorsAtEnd.join(', ') || 'N/A'}]`);
  }

  if (data.loans.length > 0) {
    lines.push('', '=== LOANS & CHARGES ===');
    for (const loan of data.loans) {
      lines.push(
        `- ${loan.lender}: ${formatIndianLakhs(loan.amountLakhs, 'crores')} | Status: ${loan.status.toUpperCase()} | ${loan.note}`
      );
    }
  }

  lines.push('', `=== DATA INTEGRITY AUDIT (${data.issues.length} ISSUES DETECTED) ===`);
  for (const issue of data.issues) {
    lines.push(
      `- [${issue.severity.toUpperCase()}] ${issue.title} (IDs: ${issue.affectedIds.join(', ') || 'N/A'}) -> Problem: ${issue.problem} | Handled: ${issue.handling}`
    );
  }

  lines.push('', '=== ALL FILINGS LEDGER ===');
  for (const f of data.filings) {
    const details =
      f.form.toLowerCase() === 'accounts'
        ? `unit=${f.unit}, rev=${f.raw.revenue}, profit=${f.raw.profit}`
        : f.form.toLowerCase() === 'incorporation'
        ? `capital=${formatExactRupees(f.raw.capital_inr)}, directors=${(f.directors ?? []).join('/')}`
        : f.form.toLowerCase() === 'share allotment'
        ? `shares=${f.shares}, raised=${formatExactRupees(f.raw.raised_inr)}`
        : f.form.toLowerCase().includes('loan')
        ? `lender=${f.lender}, amount=${formatExactRupees(f.raw.amount_inr)}`
        : f.form.toLowerCase().includes('director')
        ? `name=${f.name}`
        : f.form.toLowerCase() === 'annual return'
        ? `shareholders=${f.shareholders}`
        : '';

    lines.push(
      `- ${f.id} | ${f.form} | rawFiled="${f.rawFiled}" -> ISO=${f.parsedDateISO ?? 'INVALID'} | FY=${f.financialYear} | status=${f.status}${f.statusReason ? ` (${f.statusReason})` : ''} | ${details}${f.note ? ` | note="${f.note}"` : ''}`
    );
  }

  return lines.join('\n');
}

export const SUGGESTED_ANALYST_QUESTIONS = [
  'Give me a 30-second summary of this company.',
  'What problems did you find in the data and how did you handle them?',
  'Why does FY 2023-24 look unusual and what is the Sample Bank loan issue?',
  'How did revenue, profit, and directors change between 2016 and 2025?',
];
