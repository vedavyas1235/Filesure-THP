import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  ShieldCheck,
  Landmark,
  Users,
  Calendar,
  ArrowUpRight,
} from 'lucide-react';
import { CompanyParseResult } from '../types/filings';
import {
  DisplayUnit,
  formatDisplayDate,
  formatIndianLakhs,
  formatListWithAnd,
  formatPercent,
} from '../utils/formatters';

interface ExecutiveBriefProps {
  data: CompanyParseResult;
  displayUnit: DisplayUnit;
  fixUnitAnomaly: boolean;
}

export const ExecutiveBrief: React.FC<ExecutiveBriefProps> = ({
  data,
  displayUnit,
  fixUnitAnomaly,
}) => {
  const populated = data.years.filter((y) => !y.isMissingAccounts);
  const firstYear = populated[0];
  const latestYear = populated[populated.length - 1];
  const prevYear = populated.length >= 2 ? populated[populated.length - 2] : null;

  const getRev = (y?: (typeof populated)[number] | null) =>
    !y ? null : fixUnitAnomaly ? y.normalizedRevenueLakhs : y.rawRevenueLakhs;
  const getProf = (y?: (typeof populated)[number] | null) =>
    !y ? null : fixUnitAnomaly ? y.normalizedProfitLakhs : y.rawProfitLakhs;

  const latestRev = getRev(latestYear);
  const latestProf = getProf(latestYear);
  const prevRev = getRev(prevYear);
  const firstRev = getRev(firstYear);

  const yoyRev =
    latestRev !== null && prevRev !== null && prevRev > 0
      ? ((latestRev - prevRev) / prevRev) * 100
      : null;

  const latestMargin =
    latestRev !== null && latestProf !== null && latestRev > 0
      ? (latestProf / latestRev) * 100
      : null;

  const multipleFromStart =
    latestRev !== null && firstRev !== null && firstRev > 0
      ? latestRev / firstRev
      : null;

  const criticalCount = data.issues.filter((i) => i.severity === 'critical').length;
  const warningCount = data.issues.filter((i) => i.severity === 'warning').length;
  const infoCount = data.issues.filter((i) => i.severity === 'info').length;

  const disputedLoans = data.loans.filter((l) => l.status === 'disputed');
  const totalLoanLakhs = data.loans.reduce((sum, l) => sum + l.amountLakhs, 0);

  return (
    <section aria-label="One-minute company summary" className="space-y-4">
      {/* Executive Narrative Card */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-100/90 bg-gradient-to-br from-white via-white to-indigo-50/40 p-4 shadow-[0_6px_24px_-10px_rgba(15,23,42,0.08)] sm:p-8">
        <div
          className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-slate-900 via-indigo-600 to-emerald-500"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-700 ring-1 ring-indigo-200/60">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
              <span>1-Minute Executive Brief</span>
            </div>
            <h2 className="text-2xl font-bold tracking-[-0.025em] text-slate-950 sm:text-[28px] sm:leading-[1.2]">
              {buildHeroHeadline(data, latestRev, latestProf, multipleFromStart)}
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              {buildHeroSummary(
                data,
                firstYear?.financialYear,
                latestYear?.financialYear,
                firstRev,
                latestRev,
                latestProf,
                disputedLoans.length > 0,
                displayUnit
              )}
            </p>
          </div>

          {/* Governance Metadata Card */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3.5 text-xs shadow-2xs backdrop-blur-xs sm:p-4 lg:w-72 lg:shrink-0 lg:grid-cols-1">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Calendar className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-400">Incorporated</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {data.incorporationDateISO
                    ? formatDisplayDate(data.incorporationDateISO)
                    : 'Not recorded'}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 border-l border-slate-200/60 pl-3 lg:border-t lg:border-l-0 lg:pt-3 lg:pl-0">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Users className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-400">
                  Current Board ({data.currentDirectors.length})
                </div>
                <div className="mt-0.5 break-words font-semibold text-slate-900">
                  {data.currentDirectors.length > 0
                    ? data.currentDirectors.join(', ')
                    : 'Not specified'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Minimalist KPI Cards (2×2 on mobile for compact balance) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/85 bg-gradient-to-b from-white to-blue-50/30 p-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-slate-500">
            <span className="truncate">Revenue {latestYear ? `(${latestYear.financialYear})` : ''}</span>
            <span className="hidden sm:flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <TrendingUp className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2.5 text-lg sm:text-2xl font-bold tracking-[-0.02em] text-slate-950 tabular-nums">
            {formatIndianLakhs(latestRev, displayUnit)}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {yoyRev !== null ? (
              <span
                className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${
                  yoyRev >= 0
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/60'
                    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/60'
                }`}
              >
                {formatPercent(yoyRev, true)} YoY
              </span>
            ) : (
              <span className="text-slate-400">First recorded period</span>
            )}
            {prevYear?.hasUnitAnomaly && (
              <span className="text-slate-400">
                {fixUnitAnomaly ? 'normalized' : 'vs raw ₹8.91 L'}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/85 bg-gradient-to-b from-white to-emerald-50/30 p-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-slate-500">
            <span className="truncate">Net Profit {latestYear ? `(${latestYear.financialYear})` : ''}</span>
            <span
              className={`hidden sm:flex h-6 w-6 items-center justify-center rounded-lg ${
                (latestProf ?? 0) >= 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {(latestProf ?? 0) >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
          <div
            className={`mt-1.5 sm:mt-2.5 text-lg sm:text-2xl font-bold tracking-[-0.02em] tabular-nums ${
              (latestProf ?? 0) < 0 ? 'text-rose-700' : 'text-slate-950'
            }`}
          >
            {formatIndianLakhs(latestProf, displayUnit)}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
            {latestMargin !== null ? (
              <>
                <span className="rounded-md bg-emerald-50/80 px-1.5 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-200/60 tabular-nums">
                  {formatPercent(latestMargin)} margin
                </span>
                <span className="truncate">
                  {firstYear && (firstYear.rawProfitLakhs ?? 0) < 0 && (latestProf ?? 0) > 0
                    ? 'From Year 1 loss'
                    : 'Net profit'}
                </span>
              </>
            ) : (
              <span>No profit figure</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/85 bg-gradient-to-b from-white to-indigo-50/30 p-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-slate-500">
            <span className="truncate">Capital &amp; Debt</span>
            <span className="hidden sm:flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <Landmark className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2.5 text-lg sm:text-2xl font-bold tracking-[-0.02em] text-slate-950 tabular-nums">
            {formatIndianLakhs(
              (data.initialCapitalLakhs ?? 0) + data.totalEquityRaisedLakhs,
              displayUnit
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span>Equity</span>
            {totalLoanLakhs > 0 && (
              <>
                <span>·</span>
                <span className="font-medium text-slate-800">
                  {formatIndianLakhs(totalLoanLakhs, displayUnit)} loan
                </span>
                {disputedLoans.length > 0 && (
                  <span className="rounded-md bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-200/60">
                    Disputed
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <a
          href="#audit"
          className="group block rounded-2xl border border-amber-200/70 bg-gradient-to-b from-white to-amber-50/35 p-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] transition duration-200 hover:-translate-y-0.5 hover:border-amber-300/90 hover:shadow-md"
        >
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-slate-600">
            <span className="truncate">Data Audit</span>
            <span
              className={`hidden sm:flex h-6 w-6 items-center justify-center rounded-lg ${
                data.issues.length > 0
                  ? 'bg-amber-100/80 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {data.issues.length > 0 ? (
                <ShieldAlert className="h-3.5 w-3.5" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
          <div className="mt-1.5 sm:mt-2.5 flex items-baseline gap-1.5">
            <span className="text-lg sm:text-2xl font-bold tracking-[-0.02em] text-slate-950 tabular-nums">
              {data.issues.length}
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-600">
              {data.issues.length === 1 ? 'issue' : 'issues'}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-1 text-xs">
            <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
              {criticalCount > 0 && (
                <span className="text-rose-700">{criticalCount} critical</span>
              )}
              {warningCount > 0 && (
                <span className="text-amber-700">· {warningCount} warn</span>
              )}
              {infoCount > 0 && (
                <span className="text-slate-500">· {infoCount} info</span>
              )}
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-amber-700 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </a>
      </div>
    </section>
  );
};

function buildHeroHeadline(
  data: CompanyParseResult,
  latestRev: number | null,
  latestProf: number | null,
  multipleFromStart: number | null
): string {
  if (data.years.length === 0) {
    return `${data.companyName}: Corporate Filings Summary`;
  }
  if (multipleFromStart !== null && multipleFromStart >= 5 && (latestProf ?? 0) > 0) {
    return `Grew ${Math.round(multipleFromStart)}× from a startup loss to ${formatIndianLakhs(latestRev, 'auto')} revenue`;
  }
  if (latestRev !== null) {
    return `Reached ${formatIndianLakhs(latestRev, 'auto')} revenue across ${data.years.length} financial ${data.years.length === 1 ? 'year' : 'years'}`;
  }
  return `${data.companyName} — ${data.cleanCount} verified filings across ${data.years.length} ${data.years.length === 1 ? 'year' : 'years'}`;
}

function buildHeroSummary(
  data: CompanyParseResult,
  firstFY: string | undefined,
  latestFY: string | undefined,
  firstRev: number | null,
  latestRev: number | null,
  latestProf: number | null,
  hasDisputedLoan: boolean,
  displayUnit: DisplayUnit
): string {
  const pieces: string[] = [];

  if (data.incorporationDateISO && data.founders.length > 0) {
    pieces.push(
      `Started in ${data.incorporationDateISO.slice(0, 4)} by ${formatListWithAnd(data.founders)} with ${formatIndianLakhs(data.initialCapitalLakhs, displayUnit)} capital.`
    );
  }

  if (firstFY && latestFY && firstRev !== null && latestRev !== null) {
    const profWord =
      (latestProf ?? 0) >= 0
        ? `and ${formatIndianLakhs(latestProf, displayUnit)} net profit`
        : `and a ${formatIndianLakhs(Math.abs(latestProf ?? 0), displayUnit)} net loss`;
    pieces.push(
      `Between FY ${firstFY} and FY ${latestFY}, annual revenue expanded from ${formatIndianLakhs(firstRev, displayUnit)} to ${formatIndianLakhs(latestRev, displayUnit)} ${profWord}.`
    );
  }

  if (data.totalEquityRaisedLakhs > 0) {
    pieces.push(
      `The company raised ${formatIndianLakhs(data.totalEquityRaisedLakhs, displayUnit)} in fresh equity.`
    );
  }

  const anomalyYears = data.years
    .filter((y) => y.hasUnitAnomaly)
    .map((y) => `FY ${y.financialYear}`);
  const missingYears = data.years
    .filter((y) => y.isMissingAccounts)
    .map((y) => `FY ${y.financialYear}`);
  const revisedYears = data.years
    .filter((y) => y.isRevised)
    .map((y) => `FY ${y.financialYear}`);
  const hasDuplicates = data.issues.some((i) => i.category === 'duplicate');

  const findingsList: string[] = [];
  if (missingYears.length > 0) {
    findingsList.push(`missing ${missingYears.join(', ')} accounts`);
  }
  if (hasDuplicates) {
    findingsList.push('a duplicate filing');
  }
  if (revisedYears.length > 0) {
    findingsList.push(`revised accounts (${revisedYears.join(', ')})`);
  }
  if (anomalyYears.length > 0) {
    findingsList.push(`a probable unit typo (${anomalyYears.join(', ')})`);
  }
  if (hasDisputedLoan) {
    findingsList.push('a loan repayment date conflict');
  }

  if (findingsList.length > 0) {
    const joined =
      findingsList.length === 1
        ? findingsList[0]
        : `${findingsList.slice(0, -1).join(', ')}, and ${findingsList[findingsList.length - 1]}`;
    pieces.push(`Raw filings contain ${joined}—all normalized and documented below.`);
  } else if (data.issues.length > 0) {
    pieces.push(
      `Our audit caught and normalized ${data.issues.length} data issue${data.issues.length === 1 ? '' : 's'} automatically.`
    );
  }

  return pieces.join(' ');
}
