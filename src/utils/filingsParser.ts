import {
  CompanyParseResult,
  DataIssue,
  LoanSummary,
  NormalizedFiling,
  RawCompanyPayload,
  RawFiling,
  StoryChapter,
  YearFinancials,
} from '../types/filings';
import { formatDisplayDate, formatIndianLakhs, formatListWithAnd, DisplayUnit } from './formatters';

interface ParsedDateResult {
  iso: string | null;
  format: 'iso' | 'dmy' | 'invalid';
}

export function parseFilingDate(raw: unknown): ParsedDateResult {
  if (typeof raw !== 'string') {
    return { iso: null, format: 'invalid' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { iso: null, format: 'invalid' };
  }

  // ISO: YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return {
        iso: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        format: 'iso',
      };
    }
    return { iso: null, format: 'invalid' };
  }

  // DMY: DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return {
        iso: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        format: 'dmy',
      };
    }
    return { iso: null, format: 'invalid' };
  }

  return { iso: null, format: 'invalid' };
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1850 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function inferFinancialYearFromISO(isoDate: string): { fy: string; startYear: number } {
  const [yStr, mStr] = isoDate.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const startYear = month >= 4 ? year : year - 1;
  return {
    fy: formatFinancialYear(startYear),
    startYear,
  };
}

export function formatFinancialYear(startYear: number): string {
  const nextTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${nextTwo}`;
}

export function parseFinancialYearString(
  fy: unknown
): { fy: string; startYear: number } | null {
  if (typeof fy !== 'string') return null;
  const trimmed = fy.trim();
  const match = /^(\d{4})\s*[-–]\s*(\d{2}|\d{4})$/.exec(trimmed);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endPart = Number(match[2]);
  const expectedTwo = (startYear + 1) % 100;
  if (match[2].length === 2 && endPart !== expectedTwo) {
    return null;
  }
  if (match[2].length === 4 && endPart !== startYear + 1) {
    return null;
  }
  return {
    fy: formatFinancialYear(startYear),
    startYear,
  };
}

export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function convertToLakhs(
  value: unknown,
  unit: string | undefined
): { lakhs: number | null; knownUnit: boolean } {
  const num = toFiniteNumber(value);
  if (num === null) {
    return { lakhs: null, knownUnit: true };
  }
  const roundClean = (n: number) => Math.round(n * 1e6) / 1e6;
  const normalizedUnit = (unit ?? 'rupees').trim().toLowerCase();
  if (normalizedUnit === 'rupees' || normalizedUnit === 'inr' || normalizedUnit === 'rs') {
    return { lakhs: roundClean(num / 100_000), knownUnit: true };
  }
  if (normalizedUnit === 'lakhs' || normalizedUnit === 'lakh' || normalizedUnit === 'l') {
    return { lakhs: roundClean(num), knownUnit: true };
  }
  if (normalizedUnit === 'crores' || normalizedUnit === 'crore' || normalizedUnit === 'cr') {
    return { lakhs: roundClean(num * 100), knownUnit: true };
  }
  return { lakhs: roundClean(num / 100_000), knownUnit: false };
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function parseCompanyFilings(input: string | RawCompanyPayload): CompanyParseResult {
  let payload: RawCompanyPayload;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      return emptyResult(
        'No filings JSON provided',
        'The input is empty. Paste a company filings JSON payload or restore the sample company to view its story.',
        'Expected an object with "company" and a "filings" array.'
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse JSON.';
      return errorResult(
        'Invalid JSON syntax',
        `Could not parse input: ${msg}`,
        'Check for missing quotes, trailing commas, unescaped characters, or unclosed brackets.'
      );
    }

    if (!isPlainObject(parsed)) {
      return errorResult(
        'Unexpected JSON root type',
        `Expected a JSON object at the root, but received ${Array.isArray(parsed) ? 'an array' : typeof parsed}.`,
        'Wrap records inside { "company": "Company Name", "filings": [ ... ] }.'
      );
    }
    payload = parsed as RawCompanyPayload;
  } else if (isPlainObject(input)) {
    payload = input;
  } else {
    return errorResult(
      'Invalid input format',
      'Input must be a JSON string or company payload object.',
      'Provide a valid JSON payload with "company" and "filings".'
    );
  }

  if (!Array.isArray(payload.filings)) {
    return errorResult(
      'Missing "filings" array',
      'The JSON object does not contain a valid "filings" array.',
      'Ensure the payload includes "filings": [ ... ].'
    );
  }

  const rawCompanyName =
    typeof payload.company === 'string' && payload.company.trim()
      ? payload.company.trim()
      : 'Unnamed Company';
  const sourceNote = typeof payload.note === 'string' ? payload.note.trim() : undefined;

  if (payload.filings.length === 0) {
    return emptyResult(
      'No filings found',
      `${rawCompanyName} has 0 filings in this payload, so there are no financial records or milestones to turn into a story yet.`,
      'Add filing records (Incorporation, Accounts, Annual return, etc.) or load the sample dataset.',
      rawCompanyName,
      sourceNote
    );
  }

  const issues: DataIssue[] = [];
  const normalizedFilings: NormalizedFiling[] = [];
  const invalidRecordIds: string[] = [];
  const dmyDateIds: string[] = [];
  const unknownUnits: { id: string; unit: string }[] = [];

  // 1. Normalize each raw filing safely
  payload.filings.forEach((rawItem, idx) => {
    if (!isPlainObject(rawItem)) {
      invalidRecordIds.push(`Row #${idx + 1}`);
      return;
    }

    const raw = rawItem as RawFiling;
    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `ROW-${idx + 1}`;
    const form =
      typeof raw.form === 'string' && raw.form.trim()
        ? raw.form.trim()
        : 'Unknown form';
    const rawFiled = typeof raw.filed === 'string' ? raw.filed.trim() : '';
    const parsedDate = parseFilingDate(rawFiled);

    if (parsedDate.format === 'dmy') {
      dmyDateIds.push(id);
    }

    const explicitFY = parseFinancialYearString(raw.financial_year);
    let fy = explicitFY?.fy ?? '';
    let isInferredFY = false;

    if (!fy && parsedDate.iso) {
      fy = inferFinancialYearFromISO(parsedDate.iso).fy;
      isInferredFY = true;
    } else if (!fy) {
      fy = 'Unknown FY';
    }

    const formLower = form.toLowerCase();
    let status: NormalizedFiling['status'] = 'active';
    let statusReason: string | undefined;

    if (!parsedDate.iso || form === 'Unknown form') {
      status = 'invalid';
      statusReason = !parsedDate.iso
        ? `Unparseable or missing filing date ("${rawFiled || 'empty'}")`
        : 'Missing filing form name';
      invalidRecordIds.push(id);
    }

    const rawUnitStr =
      typeof raw.unit === 'string' && raw.unit.trim() ? raw.unit.trim() : undefined;
    let revenueLakhs: number | undefined;
    let profitLakhs: number | undefined;
    if (formLower === 'accounts') {
      const revConv = convertToLakhs(raw.revenue, rawUnitStr);
      const profConv = convertToLakhs(raw.profit, rawUnitStr);
      if (!revConv.knownUnit || !profConv.knownUnit) {
        unknownUnits.push({ id, unit: String(raw.unit ?? 'missing') });
      }
      if (revConv.lakhs !== null) revenueLakhs = revConv.lakhs;
      if (profConv.lakhs !== null) profitLakhs = profConv.lakhs;
      if (revConv.lakhs === null && profConv.lakhs === null && status !== 'invalid') {
        status = 'invalid';
        statusReason = 'Accounts filing is missing valid numeric revenue and profit.';
        invalidRecordIds.push(id);
      }
    }

    const capNum = toFiniteNumber(raw.capital_inr);
    const capitalLakhs = capNum !== null ? Math.round((capNum / 100_000) * 1e6) / 1e6 : undefined;
    const raisedNum = toFiniteNumber(raw.raised_inr);
    const raisedLakhs = raisedNum !== null ? Math.round((raisedNum / 100_000) * 1e6) / 1e6 : undefined;
    const loanNum = toFiniteNumber(raw.amount_inr);
    const loanAmountLakhs = loanNum !== null ? Math.round((loanNum / 100_000) * 1e6) / 1e6 : undefined;
    const shareholdersNum = toFiniteNumber(raw.shareholders);
    const sharesNum = toFiniteNumber(raw.shares);

    const directors = Array.isArray(raw.directors)
      ? raw.directors.filter((d): d is string => typeof d === 'string' && d.trim().length > 0).map((d) => d.trim())
      : undefined;

    normalizedFilings.push({
      uid: `${id}__${idx}`,
      rawIndex: idx,
      id,
      form,
      rawFiled,
      parsedDateISO: parsedDate.iso,
      dateFormatUsed: parsedDate.format,
      financialYear: fy,
      isInferredFY,
      status,
      statusReason,
      unit: rawUnitStr ? rawUnitStr.toLowerCase() : undefined,
      revenueLakhs,
      profitLakhs,
      normalizedRevenueLakhs: revenueLakhs,
      normalizedProfitLakhs: profitLakhs,
      capitalLakhs,
      raisedLakhs,
      loanAmountLakhs,
      directors,
      name: typeof raw.name === 'string' ? raw.name.trim() : undefined,
      shareholders: shareholdersNum !== null ? shareholdersNum : undefined,
      shares: sharesNum !== null ? sharesNum : undefined,
      lender: typeof raw.lender === 'string' ? raw.lender.trim() : undefined,
      note: typeof raw.note === 'string' ? raw.note.trim() : undefined,
      raw,
    });
  });

  if (invalidRecordIds.length > 0) {
    issues.push({
      id: 'issue-invalid-records',
      severity: 'warning',
      category: 'invalid_record',
      title: `${invalidRecordIds.length} malformed or incomplete filing record${invalidRecordIds.length > 1 ? 's' : ''} quarantined`,
      affectedIds: invalidRecordIds,
      problem: `Record(s) ${invalidRecordIds.join(', ')} had missing required fields, invalid dates, or non-numeric financial amounts.`,
      impact: 'Could crash date sorting or produce NaN totals in financial charts.',
      handling: 'Isolated malformed rows with clear error tags while continuing to process all valid filings.',
    });
  }

  if (dmyDateIds.length > 0) {
    issues.push({
      id: 'issue-mixed-date-format',
      severity: 'warning',
      category: 'date_format',
      title: 'Mixed date formats (DD/MM/YYYY vs ISO YYYY-MM-DD)',
      affectedIds: dmyDateIds,
      problem: `Filing ${dmyDateIds.join(', ')} uses DD/MM/YYYY ("${normalizedFilings.find((f) => f.id === dmyDateIds[0])?.rawFiled}") while the rest of the dataset uses ISO YYYY-MM-DD.`,
      impact: 'Standard JavaScript Date parsing treats DD/MM/YYYY as Invalid Date, causing missing points or broken sorting.',
      handling: 'Added a strict calendar-aware parser for both ISO and DD/MM/YYYY formats and normalized all dates to ISO YYYY-MM-DD.',
      rawEvidence: normalizedFilings
        .filter((f) => dmyDateIds.includes(f.id))
        .map((f) => `${f.id}: "${f.rawFiled}" -> ${f.parsedDateISO}`)
        .join(' | '),
    });
  }

  if (unknownUnits.length > 0) {
    issues.push({
      id: 'issue-unknown-units',
      severity: 'warning',
      category: 'mixed_units',
      title: 'Unrecognized monetary unit in accounts',
      affectedIds: unknownUnits.map((u) => u.id),
      problem: `Encountered unrecognized unit value(s): ${unknownUnits.map((u) => `${u.id} ("${u.unit}")`).join(', ')}.`,
      impact: 'Values may be scaled incorrectly if the unit label is unknown.',
      handling: 'Defaulted unrecognized units to INR rupees and flagged them for manual review.',
    });
  }

  // 2. Check unsorted raw order
  const validDatedFilings = normalizedFilings.filter((f) => f.parsedDateISO !== null);
  let outOfOrderCount = 0;
  const outOfOrderExamples: string[] = [];
  for (let i = 1; i < validDatedFilings.length; i++) {
    if ((validDatedFilings[i].parsedDateISO ?? '') < (validDatedFilings[i - 1].parsedDateISO ?? '')) {
      outOfOrderCount++;
      if (outOfOrderExamples.length < 2) {
        outOfOrderExamples.push(
          `${validDatedFilings[i].id} (${formatDisplayDate(validDatedFilings[i].parsedDateISO)}) follows ${validDatedFilings[i - 1].id} (${formatDisplayDate(validDatedFilings[i - 1].parsedDateISO)})`
        );
      }
    }
  }
  if (outOfOrderCount > 0) {
    issues.push({
      id: 'issue-unsorted-records',
      severity: 'info',
      category: 'unsorted_records',
      title: 'Filings array is not in chronological order',
      affectedIds: [],
      problem: `${outOfOrderCount} transition(s) in the raw JSON go backwards in time (e.g., ${outOfOrderExamples.join('; ')}).`,
      impact: 'Rendering the raw JSON sequence directly creates a confusing timeline.',
      handling: 'Sorted all timeline events deterministically by parsed filing date and mapped every event to its Indian Financial Year (Apr–Mar).',
    });
  }

  // 3. Detect duplicate filings (same ID + form + FY + normalized date + figures)
  const seenSignatures = new Map<string, NormalizedFiling>();
  const duplicatePairs: { kept: NormalizedFiling; dropped: NormalizedFiling }[] = [];

  // Prefer ISO date format as the canonical copy when deduplicating
  const dedupeCandidates = [...normalizedFilings].sort((a, b) => {
    if (a.dateFormatUsed === 'iso' && b.dateFormatUsed !== 'iso') return -1;
    if (b.dateFormatUsed === 'iso' && a.dateFormatUsed !== 'iso') return 1;
    return a.rawIndex - b.rawIndex;
  });

  for (const filing of dedupeCandidates) {
    if (filing.status === 'invalid') continue;
    const sig = [
      filing.id,
      filing.form.toLowerCase(),
      filing.financialYear,
      filing.parsedDateISO ?? filing.rawFiled,
      filing.revenueLakhs ?? '',
      filing.profitLakhs ?? '',
    ].join('|');

    const existing = seenSignatures.get(sig);
    if (existing) {
      filing.status = 'duplicate';
      filing.statusReason = `Exact duplicate of ${existing.id} (raw row #${existing.rawIndex + 1})`;
      duplicatePairs.push({ kept: existing, dropped: filing });
    } else {
      seenSignatures.set(sig, filing);
    }
  }

  if (duplicatePairs.length > 0) {
    issues.push({
      id: 'issue-duplicates',
      severity: 'warning',
      category: 'duplicate',
      title: `Duplicate filing${duplicatePairs.length > 1 ? 's' : ''} removed (${duplicatePairs.map((p) => p.kept.id).join(', ')})`,
      affectedIds: duplicatePairs.map((p) => p.kept.id),
      financialYear: duplicatePairs[0].kept.financialYear,
      problem: duplicatePairs
        .map(
          (p) =>
            `${p.kept.id} (${p.kept.form}, FY ${p.kept.financialYear}) appears twice with identical figures (${formatIndianLakhs(p.kept.revenueLakhs, 'lakhs')} revenue) — once as "${p.dropped.rawFiled}" and once as "${p.kept.rawFiled}".`
        )
        .join(' '),
      impact: 'Without deduplication, FY 2018–19 financials and filing counts would be double-counted.',
      handling: 'Kept the canonical ISO-dated filing and excluded the duplicate from financial totals while preserving it in the raw audit ledger.',
      rawEvidence: duplicatePairs
        .map((p) => `Row #${p.dropped.rawIndex + 1} ("${p.dropped.rawFiled}") === Row #${p.kept.rawIndex + 1} ("${p.kept.rawFiled}")`)
        .join(' | '),
    });
  }

  // 4. Detect mixed units across Accounts
  const accountUnits = new Set(
    normalizedFilings
      .filter((f) => f.form.toLowerCase() === 'accounts' && f.status === 'active' && f.unit)
      .map((f) => f.unit as string)
  );
  if (accountUnits.size > 1) {
    const unitList = Array.from(accountUnits).join(', ');
    const unitSamples = Array.from(accountUnits)
      .map((u) => {
        const sample = normalizedFilings.find(
          (f) => f.form.toLowerCase() === 'accounts' && f.status === 'active' && f.unit === u
        );
        return sample ? `${sample.raw.revenue} in ${u} (${sample.financialYear})` : u;
      })
      .join(', ');
    issues.push({
      id: 'issue-mixed-units',
      severity: 'info',
      category: 'mixed_units',
      title: `Monetary values reported in mixed units (${unitList})`,
      affectedIds: normalizedFilings
        .filter((f) => f.form.toLowerCase() === 'accounts' && f.status === 'active')
        .map((f) => f.id),
      problem: `Financial filings switch units across years (${unitList}) — for example, ${unitSamples}.`,
      impact: 'Plotting raw JSON numbers directly makes figures in crores appear smaller than figures in lakhs or rupees.',
      handling: 'Normalized every monetary figure to a common base (INR Lakhs) before charting, with an interactive Crores / Lakhs / Auto display toggle.',
    });
  }

  // 5. Group Accounts by FY and resolve Revised / Superseded filings
  const accountsByFY = new Map<string, NormalizedFiling[]>();
  for (const f of normalizedFilings) {
    if (f.form.toLowerCase() === 'accounts' && f.status === 'active' && f.financialYear !== 'Unknown FY') {
      const list = accountsByFY.get(f.financialYear) ?? [];
      list.push(f);
      accountsByFY.set(f.financialYear, list);
    }
  }

  const authoritativeAccountsByFY = new Map<string, NormalizedFiling>();
  const supersededMap = new Map<string, NormalizedFiling>();

  for (const [fy, list] of accountsByFY.entries()) {
    if (list.length === 1) {
      authoritativeAccountsByFY.set(fy, list[0]);
      continue;
    }

    const sorted = [...list].sort((a, b) => {
      const aRev = /revised|restated|amended/i.test(a.note ?? '') ? 1 : 0;
      const bRev = /revised|restated|amended/i.test(b.note ?? '') ? 1 : 0;
      if (aRev !== bRev) return bRev - aRev;
      const dateCmp = (b.parsedDateISO ?? '').localeCompare(a.parsedDateISO ?? '');
      if (dateCmp !== 0) return dateCmp;
      return b.rawIndex - a.rawIndex;
    });

    const winner = sorted[0];
    authoritativeAccountsByFY.set(fy, winner);

    for (let i = 1; i < sorted.length; i++) {
      const loser = sorted[i];
      loser.status = 'superseded';
      loser.statusReason = `Superseded by ${winner.id} (${winner.note || 'later filing'} on ${formatDisplayDate(winner.parsedDateISO)})`;
      supersededMap.set(fy, loser);

      const revDelta = (winner.revenueLakhs ?? 0) - (loser.revenueLakhs ?? 0);
      const profDelta = (winner.profitLakhs ?? 0) - (loser.profitLakhs ?? 0);

      issues.push({
        id: `issue-revised-${fy}`,
        severity: 'info',
        category: 'revised_filing',
        title: `Revised accounts superseded original filing for FY ${fy}`,
        affectedIds: [loser.id, winner.id],
        financialYear: fy,
        problem: `Two Accounts filings exist for FY ${fy}: ${loser.id} (${formatDisplayDate(loser.parsedDateISO)}) reported ${formatIndianLakhs(loser.revenueLakhs, 'lakhs')} revenue / ${formatIndianLakhs(loser.profitLakhs, 'lakhs')} profit, while ${winner.id} (${formatDisplayDate(winner.parsedDateISO)}, "${winner.note || 'later'}") restated them to ${formatIndianLakhs(winner.revenueLakhs, 'lakhs')} / ${formatIndianLakhs(winner.profitLakhs, 'lakhs')}.`,
        impact: `Using the earlier filing or summing both yields inaccurate FY ${fy} financials.`,
        handling: `Selected ${winner.id} as the authoritative figure for FY ${fy} (revenue ${formatIndianLakhs(revDelta, 'lakhs', { signed: true })}, profit ${formatIndianLakhs(profDelta, 'lakhs', { signed: true })}) and kept ${loser.id} in the audit trail.`,
        rawEvidence: `${loser.id}: Rev ${Number((loser.revenueLakhs ?? 0).toFixed(2))}L, Profit ${Number((loser.profitLakhs ?? 0).toFixed(2))}L -> ${winner.id}: Rev ${Number((winner.revenueLakhs ?? 0).toFixed(2))}L, Profit ${Number((winner.profitLakhs ?? 0).toFixed(2))}L`,
      });
    }
  }

  // 6. Build continuous FY range
  const fyStartYears: number[] = [];
  for (const f of normalizedFilings) {
    const parsedFY = parseFinancialYearString(f.financialYear);
    if (parsedFY) fyStartYears.push(parsedFY.startYear);
  }

  const minYear = fyStartYears.length > 0 ? Math.min(...fyStartYears) : new Date().getFullYear();
  const maxYear = fyStartYears.length > 0 ? Math.max(...fyStartYears) : minYear;
  const span = maxYear - minYear + 1;
  const isExcessiveSpan = span > 50;
  const safeMaxYear = isExcessiveSpan ? minYear + 49 : maxYear;

  if (isExcessiveSpan) {
    issues.push({
      id: 'issue-year-span-capped',
      severity: 'warning',
      category: 'invalid_record',
      title: `Extreme year span (${span} years) capped for readability`,
      affectedIds: [],
      problem: `Filings span ${minYear} to ${maxYear} (${span} years), which may indicate a date outlier.`,
      impact: 'Rendering hundreds of empty year columns degrades chart readability.',
      handling: 'Capped gap-year expansion to 50 years from the earliest filing.',
    });
  }

  // Annual returns map
  const annualReturnByFY = new Map<string, NormalizedFiling>();
  for (const f of normalizedFilings) {
    if (f.form.toLowerCase() === 'annual return' && f.status === 'active' && f.financialYear !== 'Unknown FY') {
      annualReturnByFY.set(f.financialYear, f);
    }
  }

  const years: YearFinancials[] = [];
  for (let y = minYear; y <= safeMaxYear; y++) {
    const fy = formatFinancialYear(y);
    const acc = authoritativeAccountsByFY.get(fy);
    const sup = supersededMap.get(fy);
    const ar = annualReturnByFY.get(fy);

    const revDelta =
      acc && sup && acc.revenueLakhs !== undefined && sup.revenueLakhs !== undefined
        ? acc.revenueLakhs - sup.revenueLakhs
        : undefined;
    const profDelta =
      acc && sup && acc.profitLakhs !== undefined && sup.profitLakhs !== undefined
        ? acc.profitLakhs - sup.profitLakhs
        : undefined;

    years.push({
      financialYear: fy,
      startYear: y,
      isMissingAccounts: !acc,
      authoritativeFilingId: acc?.id,
      supersededFilingId: sup?.id,
      filedDateISO: acc?.parsedDateISO ?? undefined,
      rawRevenueLakhs: acc?.revenueLakhs ?? null,
      rawProfitLakhs: acc?.profitLakhs ?? null,
      normalizedRevenueLakhs: acc?.revenueLakhs ?? null,
      normalizedProfitLakhs: acc?.profitLakhs ?? null,
      isRevised: Boolean(sup || /revised|restated/i.test(acc?.note ?? '')),
      revisionDeltaRevenueLakhs: revDelta,
      revisionDeltaProfitLakhs: profDelta,
      hasUnitAnomaly: false,
      originalUnit: acc?.unit,
      shareholders: ar?.shareholders,
      hasAnnualReturn: Boolean(ar),
    });
  }

  // 7. Detect suspected unit mislabeling (e.g. S1239 FY 2023-24 "lakhs" instead of "crores")
  const populatedYears = years.filter((y) => !y.isMissingAccounts && y.rawRevenueLakhs !== null);
  for (let i = 0; i < populatedYears.length; i++) {
    const curr = populatedYears[i];
    const prev = i > 0 ? populatedYears[i - 1] : null;
    const next = i < populatedYears.length - 1 ? populatedYears[i + 1] : null;

    if (
      curr.originalUnit === 'lakhs' &&
      curr.rawRevenueLakhs !== null &&
      curr.rawRevenueLakhs > 0 &&
      prev &&
      next &&
      prev.rawRevenueLakhs !== null &&
      next.rawRevenueLakhs !== null
    ) {
      const dropVsPrev = curr.rawRevenueLakhs / prev.rawRevenueLakhs;
      const jumpToNext = next.rawRevenueLakhs / curr.rawRevenueLakhs;
      const candidateCroresInLakhs = curr.rawRevenueLakhs * 100;

      const fitsTrajectory =
        candidateCroresInLakhs >= prev.rawRevenueLakhs * 0.4 &&
        candidateCroresInLakhs <= next.rawRevenueLakhs * 2.5;

      if (dropVsPrev < 0.1 && jumpToNext > 10 && fitsTrajectory) {
        curr.hasUnitAnomaly = true;
        curr.normalizedRevenueLakhs = candidateCroresInLakhs;
        curr.normalizedProfitLakhs =
          curr.rawProfitLakhs !== null ? curr.rawProfitLakhs * 100 : null;

        const margin =
          curr.rawProfitLakhs !== null
            ? ((curr.rawProfitLakhs / curr.rawRevenueLakhs) * 100).toFixed(1)
            : 'N/A';
        const prevMargin =
          prev.rawProfitLakhs !== null && prev.rawRevenueLakhs > 0
            ? `${((prev.rawProfitLakhs / prev.rawRevenueLakhs) * 100).toFixed(1)}%`
            : null;
        const nextMargin =
          next.rawProfitLakhs !== null && next.rawRevenueLakhs > 0
            ? `${((next.rawProfitLakhs / next.rawRevenueLakhs) * 100).toFixed(1)}%`
            : null;
        const neighborMarginText =
          prevMargin && nextMargin
            ? `${prevMargin} (${prev.financialYear}) and ${nextMargin} (${next.financialYear})`
            : prevMargin ?? nextMargin ?? 'neighboring years';
        const crashPct = ((1 - dropVsPrev) * 100).toFixed(1);
        const reboundMult = Math.round(jumpToNext);

        curr.unitAnomalyNote = `Filed as ${curr.rawRevenueLakhs} lakhs (₹${curr.rawRevenueLakhs.toFixed(2)} L), which implies a ${crashPct}% collapse followed by a ${reboundMult}× rebound, while profit margin stayed ~${margin}%. Almost certainly intended as crores (₹${curr.rawRevenueLakhs.toFixed(2)} Cr = ${formatIndianLakhs(candidateCroresInLakhs, 'lakhs')}).`;

        const authFiling = normalizedFilings.find((f) => f.id === curr.authoritativeFilingId && f.status === 'active');
        if (authFiling) {
          authFiling.normalizedRevenueLakhs = curr.normalizedRevenueLakhs;
          authFiling.normalizedProfitLakhs = curr.normalizedProfitLakhs ?? undefined;
          authFiling.hasUnitFix = true;
          authFiling.status = 'flagged';
          authFiling.statusReason = `Probable unit typo (lakhs → crores); normalized to ${formatIndianLakhs(candidateCroresInLakhs, 'crores')}`;
        }

        issues.push({
          id: `issue-unit-anomaly-${curr.financialYear}`,
          severity: 'critical',
          category: 'unit_mismatch',
          title: `Probable unit mislabeling in FY ${curr.financialYear} (${curr.authoritativeFilingId})`,
          affectedIds: curr.authoritativeFilingId ? [curr.authoritativeFilingId] : [],
          financialYear: curr.financialYear,
          problem: `${curr.authoritativeFilingId} reports revenue ${curr.rawRevenueLakhs} and profit ${curr.rawProfitLakhs} with unit "lakhs" — sitting right between ${formatIndianLakhs(prev.rawRevenueLakhs, 'crores')} (${prev.financialYear}) and ${formatIndianLakhs(next.rawRevenueLakhs, 'crores')} (${next.financialYear}). Literally reading it as lakhs implies a ${crashPct}% crash and a ${reboundMult}× rebound, even though the profit margin (${margin}%) matches neighboring years (${neighborMarginText}).`,
          impact: `Makes a steadily growing company look like it nearly shut down in FY ${curr.financialYear}.`,
          handling: `Flagged as a probable "lakhs" vs "crores" entry typo. Default view normalizes FY ${curr.financialYear} to ${formatIndianLakhs(candidateCroresInLakhs, 'crores')} (profit ${formatIndianLakhs(curr.normalizedProfitLakhs, 'lakhs')}), with a one-click toggle to inspect the literal as-filed figure.`,
          rawEvidence: `Filed: unit="lakhs", revenue=${curr.rawRevenueLakhs}, profit=${curr.rawProfitLakhs} | Inferred: ₹${curr.rawRevenueLakhs} Cr / ₹${curr.rawProfitLakhs} Cr`,
        });
      }
    }
  }

  // 8. Missing Accounts years & Missing Annual Returns
  const missingAccountsYears = years.filter((y) => y.isMissingAccounts).map((y) => y.financialYear);
  if (missingAccountsYears.length > 0) {
    issues.push({
      id: 'issue-missing-accounts',
      severity: 'warning',
      category: 'missing_year',
      title: `Missing Accounts filing${missingAccountsYears.length > 1 ? 's' : ''} (${missingAccountsYears.join(', ')})`,
      affectedIds: [],
      financialYear: missingAccountsYears.join(', '),
      problem: `No Accounts (financial statement) filing is present for ${missingAccountsYears.join(', ')}.`,
      impact: 'Connecting neighboring years directly in charts hides a full year of missing financial disclosure.',
      handling: 'Preserved an explicit gap slot on both the chart and year-by-year timeline so the missing year is immediately visible to CAs and business owners.',
    });
  }

  const missingReturnYears = years.filter((y) => !y.hasAnnualReturn).map((y) => y.financialYear);
  if (missingReturnYears.length > 0 && annualReturnByFY.size > 0) {
    const arList = Array.from(annualReturnByFY.values()).sort((a, b) =>
      a.financialYear.localeCompare(b.financialYear)
    );
    const firstAr = arList[0];
    const lastAr = arList[arList.length - 1];
    const growthNote =
      firstAr &&
      lastAr &&
      firstAr.shareholders !== undefined &&
      lastAr.shareholders !== undefined &&
      lastAr.shareholders !== firstAr.shareholders
        ? ` For example, shareholders changed from ${firstAr.shareholders} (${firstAr.financialYear}) to ${lastAr.shareholders} (${lastAr.financialYear}) without intervening annual return records.`
        : '';
    issues.push({
      id: 'issue-missing-annual-returns',
      severity: 'info',
      category: 'compliance_gap',
      title: `Incomplete Annual Return history (${missingReturnYears.length} of ${years.length} years absent)`,
      affectedIds: arList.map((f) => f.id),
      problem: `Annual returns are only present for ${arList.map((f) => f.financialYear).join(', ')}.${growthNote}`,
      impact: 'Leaves exact timing of intermediate shareholder changes undocumented in this extract.',
      handling: 'Noted shareholder count milestones only where verified by Annual return filings and highlighted the documentation gap.',
    });
  }

  // 9. Loan reconciliation & chronological contradiction check
  const loanRegistrations = normalizedFilings.filter(
    (f) => f.form.toLowerCase() === 'loan registered' && f.status !== 'invalid'
  );
  const loanRepayments = normalizedFilings.filter(
    (f) => f.form.toLowerCase() === 'loan repaid' && f.status !== 'invalid'
  );

  const loans: LoanSummary[] = [];
  const usedRepayments = new Set<string>();

  for (const reg of loanRegistrations) {
    const matchRep = loanRepayments.find(
      (rep) =>
        !usedRepayments.has(rep.uid) &&
        (rep.lender ?? '').toLowerCase() === (reg.lender ?? '').toLowerCase() &&
        rep.loanAmountLakhs === reg.loanAmountLakhs
    );

    if (matchRep) {
      usedRepayments.add(matchRep.uid);
      const isChronoConflict =
        Boolean(matchRep.parsedDateISO && reg.parsedDateISO) &&
        (matchRep.parsedDateISO as string) < (reg.parsedDateISO as string);

      if (isChronoConflict) {
        matchRep.status = 'flagged';
        matchRep.statusReason = `Dated ${formatDisplayDate(matchRep.parsedDateISO)}, which is before loan registration (${formatDisplayDate(reg.parsedDateISO)})`;

        const prevRaw =
          matchRep.rawIndex > 0 ? normalizedFilings[matchRep.rawIndex - 1] : null;
        const nextRaw =
          matchRep.rawIndex < normalizedFilings.length - 1
            ? normalizedFilings[matchRep.rawIndex + 1]
            : null;
        const seqHint =
          prevRaw && nextRaw
            ? ` Notably, ID ${matchRep.id} sits between ${prevRaw.id} (${formatDisplayDate(prevRaw.parsedDateISO)}) and ${nextRaw.id} (${formatDisplayDate(nextRaw.parsedDateISO)}) in the filing sequence.`
            : '';

        issues.push({
          id: `issue-loan-chrono-${reg.id}-${matchRep.id}`,
          severity: 'critical',
          category: 'chronology_conflict',
          title: `Impossible loan timeline: repaid before registered (${matchRep.id} vs ${reg.id})`,
          affectedIds: [reg.id, matchRep.id],
          problem: `${reg.id} records a ${formatIndianLakhs(reg.loanAmountLakhs, 'crores')} loan from ${reg.lender ?? 'lender'} registered on ${formatDisplayDate(reg.parsedDateISO)}, while ${matchRep.id} records the loan repaid on ${formatDisplayDate(matchRep.parsedDateISO)} — BEFORE it was taken!${seqHint}`,
          impact: `Auto-reconciling the loan as "Repaid" on ${formatDisplayDate(matchRep.parsedDateISO)} would misrepresent the company’s debt history.`,
          handling: 'Preserved the raw filing date without guessing a replacement year, marked the loan status as "Disputed / Verify Date", and surfaced both filings side-by-side.',
          rawEvidence: `${reg.id} (Loan registered): ${reg.rawFiled} | ${matchRep.id} (Loan repaid): ${matchRep.rawFiled}`,
        });

        loans.push({
          lender: reg.lender ?? 'Unknown Lender',
          amountLakhs: reg.loanAmountLakhs ?? 0,
          registeredDateISO: reg.parsedDateISO ?? undefined,
          registeredId: reg.id,
          repaidDateISO: matchRep.parsedDateISO ?? undefined,
          repaidId: matchRep.id,
          status: 'disputed',
          note: `Repayment filing (${matchRep.id}) is dated ${formatDisplayDate(matchRep.parsedDateISO)} — before registration on ${formatDisplayDate(reg.parsedDateISO)}. Needs MCA charge verification.`,
        });
      } else {
        loans.push({
          lender: reg.lender ?? 'Unknown Lender',
          amountLakhs: reg.loanAmountLakhs ?? 0,
          registeredDateISO: reg.parsedDateISO ?? undefined,
          registeredId: reg.id,
          repaidDateISO: matchRep.parsedDateISO ?? undefined,
          repaidId: matchRep.id,
          status: 'repaid',
          note: `Registered ${formatDisplayDate(reg.parsedDateISO)} and repaid ${formatDisplayDate(matchRep.parsedDateISO)}.`,
        });
      }
    } else {
      loans.push({
        lender: reg.lender ?? 'Unknown Lender',
        amountLakhs: reg.loanAmountLakhs ?? 0,
        registeredDateISO: reg.parsedDateISO ?? undefined,
        registeredId: reg.id,
        status: 'active',
        note: `Registered ${formatDisplayDate(reg.parsedDateISO)}; no repayment filing on record.`,
      });
    }
  }

  for (const rep of loanRepayments) {
    if (!usedRepayments.has(rep.uid)) {
      loans.push({
        lender: rep.lender ?? 'Unknown Lender',
        amountLakhs: rep.loanAmountLakhs ?? 0,
        repaidDateISO: rep.parsedDateISO ?? undefined,
        repaidId: rep.id,
        status: 'disputed',
        note: `Repayment recorded on ${formatDisplayDate(rep.parsedDateISO)} with no matching loan registration filing.`,
      });
    }
  }

  // 10. Chronological sorting of all filings for timeline & ledger
  const sortedFilings = [...normalizedFilings].sort((a, b) => {
    const aDate = a.parsedDateISO ?? '9999-99-99';
    const bDate = b.parsedDateISO ?? '9999-99-99';
    if (aDate !== bDate) return aDate.localeCompare(bDate);
    return a.id.localeCompare(b.id);
  });

  // Track founders & directors over time
  const activeFilingsSorted = sortedFilings.filter(
    (f) => f.status !== 'duplicate' && f.status !== 'invalid'
  );

  let founders: string[] = [];
  let initialCapitalLakhs: number | null = null;
  let incorporationDateISO: string | null = null;
  let totalEquityRaisedLakhs = 0;
  let latestShareholders: number | null = null;

  for (const f of activeFilingsSorted) {
    const formLower = f.form.toLowerCase();
    if (formLower === 'incorporation') {
      if (f.directors && f.directors.length > 0 && founders.length === 0) {
        founders = [...f.directors];
      }
      if (f.capitalLakhs !== undefined) {
        initialCapitalLakhs = f.capitalLakhs;
      }
      if (f.parsedDateISO) {
        incorporationDateISO = f.parsedDateISO;
      }
    }
    if (formLower === 'share allotment' && f.raisedLakhs !== undefined) {
      totalEquityRaisedLakhs += f.raisedLakhs;
    }
    if (formLower === 'annual return' && f.shareholders !== undefined) {
      latestShareholders = f.shareholders;
    }
  }

  // Build Year-by-Year Story Chapters
  const chapters: StoryChapter[] = [];
  let directorSet = new Set<string>(founders);

  for (let i = 0; i < years.length; i++) {
    const yr = years[i];
    const prevYr = i > 0 ? years[i - 1] : null;
    const events = activeFilingsSorted.filter((f) => f.financialYear === yr.financialYear);

    // Update directors in chronological order for this FY (skip incorporation since we seeded founders if FY matches)
    for (const ev of events) {
      const formLower = ev.form.toLowerCase();
      if (formLower === 'incorporation' && ev.directors) {
        directorSet = new Set(ev.directors);
      } else if (formLower === 'director joined' && ev.name) {
        directorSet.add(ev.name);
      } else if (formLower === 'director left' && ev.name) {
        directorSet.delete(ev.name);
      }
    }

    const chapterInfo = buildChapterNarrative(yr, prevYr, events);
    chapters.push({
      financialYear: yr.financialYear,
      startYear: yr.startYear,
      headline: chapterInfo.headline,
      summary: chapterInfo.summary,
      tags: chapterInfo.tags,
      events,
      financials: yr,
      directorsAtEnd: Array.from(directorSet),
      isGapYear: yr.isMissingAccounts && events.length === 0,
      hasWarning: yr.isMissingAccounts || yr.hasUnitAnomaly || events.some((e) => e.status === 'flagged'),
    });
  }

  return {
    state: 'ok',
    companyName: rawCompanyName,
    sourceNote,
    rawCount: payload.filings.length,
    cleanCount: activeFilingsSorted.length,
    years,
    chapters,
    filings: sortedFilings,
    issues,
    loans,
    currentDirectors: Array.from(directorSet),
    founders,
    initialCapitalLakhs,
    totalEquityRaisedLakhs,
    latestShareholders,
    incorporationDateISO,
  };
}

export function buildChapterNarrative(
  yr: YearFinancials,
  prevYr: YearFinancials | null,
  events: NormalizedFiling[],
  options?: { fixUnitAnomaly?: boolean; displayUnit?: DisplayUnit }
): { headline: string; summary: string; tags: string[] } {
  const fixUnit = options?.fixUnitAnomaly ?? true;
  const unitMode = options?.displayUnit ?? 'auto';
  const tags: string[] = [];
  const parts: string[] = [];

  const inc = events.find((e) => e.form.toLowerCase() === 'incorporation');
  const shareAllotment = events.find((e) => e.form.toLowerCase() === 'share allotment');
  const loanReg = events.find((e) => e.form.toLowerCase() === 'loan registered');
  const loanRep = events.find((e) => e.form.toLowerCase() === 'loan repaid');
  const dirLeft = events.filter((e) => e.form.toLowerCase() === 'director left');
  const dirJoined = events.filter((e) => e.form.toLowerCase() === 'director joined');
  const ar = events.find((e) => e.form.toLowerCase() === 'annual return');

  if (inc) {
    tags.push('Incorporated');
    const foundersText = inc.directors?.length ? formatListWithAnd(inc.directors) : 'the founding directors';
    parts.push(
      `Incorporated on ${formatDisplayDate(inc.parsedDateISO)} by ${foundersText} with ${formatIndianLakhs(inc.capitalLakhs, 'lakhs')} initial capital.`
    );
  }

  if (shareAllotment) {
    tags.push('Equity Raised');
    parts.push(
      `Raised ${formatIndianLakhs(shareAllotment.raisedLakhs, 'lakhs')} by issuing ${(shareAllotment.shares ?? 0).toLocaleString('en-IN')} shares.`
    );
  }

  if (loanReg) {
    tags.push('Debt Taken');
    parts.push(
      `Registered a ${formatIndianLakhs(loanReg.loanAmountLakhs, 'crores')} loan from ${loanReg.lender ?? 'a lender'} on ${formatDisplayDate(loanReg.parsedDateISO)}.`
    );
  }

  if (loanRep) {
    tags.push(loanRep.status === 'flagged' ? 'Loan Date Conflict' : 'Loan Repaid');
    if (loanRep.status === 'flagged') {
      parts.push(
        `A loan repayment filing (${loanRep.id}) carries a ${formatDisplayDate(loanRep.parsedDateISO)} date — before the loan registration date — and is flagged for verification.`
      );
    } else {
      parts.push(
        `Repaid ${formatIndianLakhs(loanRep.loanAmountLakhs, 'crores')} loan to ${loanRep.lender ?? 'lender'}.`
      );
    }
  }

  if (dirLeft.length > 0 || dirJoined.length > 0) {
    tags.push('Board Change');
    const leftNames = dirLeft.map((d) => d.name).filter(Boolean).join(', ');
    const joinedNames = dirJoined.map((d) => d.name).filter(Boolean).join(', ');
    if (leftNames && joinedNames) {
      parts.push(`Leadership transitioned on ${formatDisplayDate(dirLeft[0].parsedDateISO)}: ${leftNames} stepped down and ${joinedNames} joined the board.`);
    } else if (leftNames) {
      parts.push(`${leftNames} stepped down from the board.`);
    } else if (joinedNames) {
      parts.push(`${joinedNames} joined the board.`);
    }
  }

  if (yr.isMissingAccounts) {
    tags.push('Missing Accounts');
    parts.push(`No financial accounts or annual return were recorded for FY ${yr.financialYear}, leaving a 1-year gap in reported revenue and profit.`);
  } else {
    const rev = (fixUnit ? yr.normalizedRevenueLakhs : yr.rawRevenueLakhs) ?? 0;
    const prof = (fixUnit ? yr.normalizedProfitLakhs : yr.rawProfitLakhs) ?? 0;
    const prevRev = prevYr
      ? fixUnit
        ? prevYr.normalizedRevenueLakhs
        : prevYr.rawRevenueLakhs
      : null;
    const prevProf = prevYr
      ? fixUnit
        ? prevYr.normalizedProfitLakhs
        : prevYr.rawProfitLakhs
      : null;

    if (yr.isRevised) {
      tags.push('Restated Accounts');
    }
    if (yr.hasUnitAnomaly) {
      tags.push(fixUnit ? 'Unit Anomaly Corrected' : 'Unit Typo (Raw)');
    }

    let growthClause = '';
    if (prevRev && prevRev > 0) {
      const pct = ((rev - prevRev) / prevRev) * 100;
      growthClause = ` (${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(0)}% YoY)`;
    }

    const profitClause =
      prof >= 0
        ? `generated ${formatIndianLakhs(prof, unitMode)} net profit`
        : `posted a ${formatIndianLakhs(Math.abs(prof), unitMode)} net loss`;

    let revisionNote = '';
    if (yr.isRevised && yr.revisionDeltaRevenueLakhs !== undefined) {
      revisionNote = ` Figures reflect the revised filing (${formatDisplayDate(yr.filedDateISO)}, ${formatIndianLakhs(yr.revisionDeltaRevenueLakhs, unitMode, { signed: true })} revenue adjustment).`;
    }

    let turnNote = '';
    if (prevProf !== null && prevProf !== undefined && prevProf < 0 && prof > 0) {
      turnNote = ' Returned to profitability.';
    }

    parts.push(
      `Recorded ${formatIndianLakhs(rev, unitMode)} in revenue${growthClause} and ${profitClause}.${revisionNote}${turnNote}`
    );
  }

  if (ar && ar.shareholders !== undefined) {
    tags.push(`${ar.shareholders} Shareholders`);
    if (ar.shareholders > 2) {
      parts.push(`Annual return confirmed ownership expanded to ${ar.shareholders} shareholders.`);
    }
  }

  // Dynamic Headline selection (never hardcodes company-specific numbers)
  const revVal = (fixUnit ? yr.normalizedRevenueLakhs : yr.rawRevenueLakhs) ?? null;
  const profVal = (fixUnit ? yr.normalizedProfitLakhs : yr.rawProfitLakhs) ?? null;
  const prevRevVal = prevYr
    ? (fixUnit ? prevYr.normalizedRevenueLakhs : prevYr.rawRevenueLakhs)
    : null;
  const prevProfVal = prevYr
    ? (fixUnit ? prevYr.normalizedProfitLakhs : prevYr.rawProfitLakhs)
    : null;
  const growthMultiple =
    prevRevVal && prevRevVal > 0 && revVal !== null ? revVal / prevRevVal : null;
  const growthPct =
    prevRevVal && prevRevVal > 0 && revVal !== null
      ? ((revVal - prevRevVal) / prevRevVal) * 100
      : null;

  let headline = `FY ${yr.financialYear} Performance`;
  if (inc) {
    headline =
      (profVal ?? 0) < 0
        ? 'Founding Year & Startup Loss'
        : 'Founding Year & Initial Operations';
  } else if (yr.isMissingAccounts && (dirLeft.length > 0 || dirJoined.length > 0)) {
    headline = 'Board Transition & Missing Accounts';
  } else if (yr.isMissingAccounts) {
    headline = 'Missing Financial Year';
  } else if (yr.hasUnitAnomaly) {
    headline = fixUnit
      ? 'Continued Growth (Unit Typo Flagged)'
      : 'Reported Drop (Probable Unit Typo)';
  } else if (yr.isRevised) {
    headline = 'Restated Accounts & Financial Update';
  } else if (loanReg && (profVal ?? 0) < 0) {
    headline = 'Bank Debt Raised & Net Loss';
  } else if (shareAllotment) {
    const scaleLabel =
      growthMultiple !== null && growthMultiple >= 1.8
        ? `${growthMultiple >= 3 ? Math.round(growthMultiple) : growthMultiple.toFixed(1)}× Scale-Up`
        : growthPct !== null && growthPct > 0
        ? `+${Math.round(growthPct)}% Growth`
        : 'Equity Raise';
    headline = `Equity Raised & ${scaleLabel}`;
  } else if (prevProfVal !== null && prevProfVal < 0 && (profVal ?? 0) > 0) {
    if (growthMultiple !== null && growthMultiple >= 2) {
      const multStr = growthMultiple >= 3 ? `${Math.round(growthMultiple)}×` : `${growthMultiple.toFixed(1)}×`;
      headline = `${multStr} Revenue Jump & First Profit`;
    } else if (growthPct !== null && growthPct > 0) {
      headline = `+${Math.round(growthPct)}% Revenue Growth & Return to Profit`;
    } else {
      headline = 'Turnaround to Net Profit';
    }
  } else if (ar && (ar.shareholders ?? 0) > 2 && revVal !== null) {
    headline = `${formatIndianLakhs(revVal, unitMode)} Revenue & ${ar.shareholders} Shareholders`;
  } else if (revVal !== null && revVal >= 1000 && (!prevRevVal || prevRevVal < 1000)) {
    headline = `Milestone: Reached ${formatIndianLakhs(revVal, unitMode)} Revenue`;
  } else if (growthPct !== null) {
    headline = `FY ${yr.financialYear} (${growthPct >= 0 ? '+' : ''}${Math.round(growthPct)}% YoY Revenue)`;
  }

  return {
    headline,
    summary: parts.join(' '),
    tags,
  };
}

function emptyResult(
  errorTitle: string,
  errorMessage: string,
  errorHint: string,
  companyName = 'No Company Loaded',
  sourceNote?: string
): CompanyParseResult {
  return {
    state: 'empty',
    errorTitle,
    errorMessage,
    errorHint,
    companyName,
    sourceNote,
    rawCount: 0,
    cleanCount: 0,
    years: [],
    chapters: [],
    filings: [],
    issues: [],
    loans: [],
    currentDirectors: [],
    founders: [],
    initialCapitalLakhs: null,
    totalEquityRaisedLakhs: 0,
    latestShareholders: null,
    incorporationDateISO: null,
  };
}

function errorResult(
  errorTitle: string,
  errorMessage: string,
  errorHint: string
): CompanyParseResult {
  return {
    state: 'error',
    errorTitle,
    errorMessage,
    errorHint,
    companyName: 'Invalid Filings Input',
    rawCount: 0,
    cleanCount: 0,
    years: [],
    chapters: [],
    filings: [],
    issues: [],
    loans: [],
    currentDirectors: [],
    founders: [],
    initialCapitalLakhs: null,
    totalEquityRaisedLakhs: 0,
    latestShareholders: null,
    incorporationDateISO: null,
  };
}
