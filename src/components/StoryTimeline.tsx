import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Users,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { NormalizedFiling, StoryChapter } from '../types/filings';
import {
  DisplayUnit,
  formatDisplayDate,
  formatExactRupees,
  formatIndianLakhs,
} from '../utils/formatters';
import { buildChapterNarrative } from '../utils/filingsParser';

interface StoryTimelineProps {
  chapters: StoryChapter[];
  displayUnit: DisplayUnit;
  fixUnitAnomaly: boolean;
}

export const StoryTimeline: React.FC<StoryTimelineProps> = ({
  chapters,
  displayUnit,
  fixUnitAnomaly,
}) => {
  const [expandedFYs, setExpandedFYs] = useState<Record<string, boolean>>({});
  const [showAllChapters, setShowAllChapters] = useState(false);

  if (chapters.length === 0) return null;

  const visibleChapters = showAllChapters ? chapters : chapters.slice(0, 12);
  const hiddenCount = chapters.length - visibleChapters.length;

  const toggleFY = (fy: string) => {
    setExpandedFYs((prev) => ({ ...prev, [fy]: !prev[fy] }));
  };

  return (
    <section
      id="timeline"
      aria-label="Year by year company story"
      className="scroll-mt-24 rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] sm:p-7"
    >
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-lg font-bold tracking-[-0.015em] text-slate-950 sm:text-xl">
          What Happened, Year by Year
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          Filings grouped by Indian Financial Year (April – March), combining financials, equity raises, debt, and board changes.
        </p>
      </div>

      <div className="mt-6 relative">
        {/* Vertical timeline rail */}
        <div
          className="absolute top-2 bottom-2 left-[11px] w-0.5 bg-gradient-to-b from-indigo-200 via-slate-200 to-emerald-200 sm:left-[19px]"
          aria-hidden="true"
        />

        <div className="space-y-6">
          {visibleChapters.map((chapter, idx) => {
            const isExpanded = Boolean(expandedFYs[chapter.financialYear]);
            const yr = chapter.financials;
            const prevYr = idx > 0 ? visibleChapters[idx - 1].financials ?? null : null;
            const liveNarrative = yr
              ? buildChapterNarrative(yr, prevYr, chapter.events, {
                  fixUnitAnomaly,
                  displayUnit,
                })
              : {
                  headline: chapter.headline,
                  summary: chapter.summary,
                  tags: chapter.tags,
                };
            const rev =
              yr && !yr.isMissingAccounts
                ? fixUnitAnomaly
                  ? yr.normalizedRevenueLakhs
                  : yr.rawRevenueLakhs
                : null;
            const prof =
              yr && !yr.isMissingAccounts
                ? fixUnitAnomaly
                  ? yr.normalizedProfitLakhs
                  : yr.rawProfitLakhs
                : null;

            return (
              <article
                key={chapter.financialYear}
                className="relative pl-8 sm:pl-12"
              >
                {/* Timeline node */}
                <div
                  className={`absolute top-1 left-0 flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white ring-4 ring-white shadow-xs sm:h-10 sm:w-10 ${
                    chapter.hasWarning
                      ? 'border-amber-400 text-amber-600'
                      : 'border-indigo-600 text-indigo-700'
                  }`}
                >
                  {chapter.hasWarning ? (
                    <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : chapter.events.length === 0 ? (
                    <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
                  )}
                </div>

                {/* Chapter Card */}
                <div
                  className={`rounded-xl border p-4 transition ${
                    chapter.isGapYear
                      ? 'border-dashed border-amber-300/90 bg-amber-50/35'
                      : chapter.hasWarning
                      ? 'border-amber-200/85 bg-gradient-to-br from-white to-amber-50/25'
                      : 'border-slate-200/85 bg-gradient-to-br from-white to-slate-50/40'
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-gradient-to-r from-slate-950 to-indigo-950 px-2 py-0.5 font-mono text-xs font-bold text-white">
                          FY {chapter.financialYear}
                        </span>
                        {liveNarrative.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tagStyle(
                              tag
                            )}`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900 sm:text-lg">
                        {liveNarrative.headline}
                      </h3>
                    </div>

                    {/* Quick FY Financial Pill */}
                    {yr && !yr.isMissingAccounts && (
                      <div className="flex shrink-0 items-center gap-3 rounded-lg bg-slate-50 px-3 py-1.5 text-xs ring-1 ring-slate-200/70">
                        <div>
                          <span className="text-slate-500">Rev </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatIndianLakhs(rev, displayUnit)}
                          </span>
                        </div>
                        <span className="text-slate-300">·</span>
                        <div>
                          <span className="text-slate-500">
                            {(prof ?? 0) < 0 ? 'Loss ' : 'Profit '}
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              (prof ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatIndianLakhs(prof, displayUnit)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-slate-600 break-words">
                    {liveNarrative.summary}
                  </p>

                  {/* Footer: Directors + Toggle Filings */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5 text-slate-500">
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      <span className="break-words">
                        Board:{' '}
                        <strong className="font-semibold text-slate-700">
                          {chapter.directorsAtEnd.length > 0
                            ? chapter.directorsAtEnd.join(', ')
                            : 'Not listed'}
                        </strong>
                      </span>
                    </div>

                    {chapter.events.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleFY(chapter.financialYear)}
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                      >
                        <span>
                          {isExpanded
                            ? 'Hide filings'
                            : `View ${chapter.events.length} filing${
                                chapter.events.length > 1 ? 's' : ''
                              }`}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Expanded Filings List */}
                  {isExpanded && chapter.events.length > 0 && (
                    <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                      {chapter.events.map((ev) => (
                        <FilingMiniRow
                          key={ev.uid}
                          filing={ev}
                          displayUnit={displayUnit}
                          fixUnitAnomaly={fixUnitAnomaly}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {hiddenCount > 0 && (
        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => setShowAllChapters(true)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer"
          >
            Show {hiddenCount} more financial years
          </button>
        </div>
      )}
    </section>
  );
};

const FilingMiniRow: React.FC<{
  filing: NormalizedFiling;
  displayUnit: DisplayUnit;
  fixUnitAnomaly: boolean;
}> = ({ filing, displayUnit, fixUnitAnomaly }) => {
  const rev = fixUnitAnomaly ? filing.normalizedRevenueLakhs : filing.revenueLakhs;
  const prof = fixUnitAnomaly ? filing.normalizedProfitLakhs : filing.profitLakhs;

  return (
    <div className="flex flex-col gap-1 rounded-md border border-slate-200/80 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold text-slate-800">{filing.id}</span>
          <span className="font-semibold text-slate-900">{filing.form}</span>
          <span className="text-slate-500">{formatDisplayDate(filing.parsedDateISO)}</span>
          {filing.status !== 'active' && (
            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-800">
              {filing.status}
            </span>
          )}
        </div>
        {filing.note && (
          <p className="mt-0.5 break-words text-slate-500">Note: {filing.note}</p>
        )}
        {filing.statusReason && (
          <p className="mt-0.5 break-words text-rose-700">{filing.statusReason}</p>
        )}
      </div>

      <div className="shrink-0 font-mono text-slate-700 tabular-nums">
        {filing.form.toLowerCase() === 'accounts' && (
          <span>
            Rev {formatIndianLakhs(rev, displayUnit)} · Profit{' '}
            {formatIndianLakhs(prof, displayUnit)}
          </span>
        )}
        {filing.form.toLowerCase() === 'incorporation' &&
          filing.capitalLakhs !== undefined && (
            <span>Capital {formatExactRupees(filing.capitalLakhs * 100_000)}</span>
          )}
        {filing.form.toLowerCase() === 'share allotment' &&
          filing.raisedLakhs !== undefined && (
            <span>
              {(filing.shares ?? 0).toLocaleString('en-IN')} shares ·{' '}
              {formatExactRupees(filing.raisedLakhs * 100_000)}
            </span>
          )}
        {(filing.form.toLowerCase() === 'loan registered' ||
          filing.form.toLowerCase() === 'loan repaid') && (
          <span>
            {filing.lender} · {filing.loanAmountLakhs !== undefined ? formatExactRupees(filing.loanAmountLakhs * 100_000) : '—'}
          </span>
        )}
        {(filing.form.toLowerCase() === 'director left' ||
          filing.form.toLowerCase() === 'director joined') && (
          <span>{filing.name}</span>
        )}
        {filing.form.toLowerCase() === 'annual return' && (
          <span>{filing.shareholders} shareholders</span>
        )}
      </div>
    </div>
  );
};

function tagStyle(tag: string): string {
  if (tag.includes('Conflict') || tag.includes('Missing')) {
    return 'bg-rose-50 text-rose-800 ring-1 ring-rose-200/80';
  }
  if (tag.includes('Anomaly') || tag.includes('Debt')) {
    return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80';
  }
  if (tag.includes('Revised') || tag.includes('Restated')) {
    return 'bg-blue-50 text-blue-800 ring-1 ring-blue-200/80';
  }
  if (tag.includes('Equity') || tag.includes('Incorporated')) {
    return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80';
  }
  return 'bg-slate-100 text-slate-700';
}
