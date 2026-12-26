import React, { useMemo, useState } from 'react';
import { ArrowDownUp, Search, X } from 'lucide-react';
import { NormalizedFiling } from '../types/filings';
import {
  DisplayUnit,
  formatDisplayDate,
  formatExactRupees,
  formatIndianLakhs,
} from '../utils/formatters';

interface FilingsLedgerProps {
  filings: NormalizedFiling[];
  displayUnit: DisplayUnit;
  fixUnitAnomaly: boolean;
}

const PAGE_SIZE = 20;

export const FilingsLedger: React.FC<FilingsLedgerProps> = ({
  filings,
  displayUnit,
  fixUnitAnomaly,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'non_active'>('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const trimmedQuery = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    const matched = filings.filter((f) => {
      if (statusFilter === 'active' && f.status !== 'active') return false;
      if (statusFilter === 'non_active' && f.status === 'active') return false;
      if (!trimmedQuery) return true;

      const haystack = [
        f.id,
        f.form,
        f.financialYear,
        f.rawFiled,
        f.parsedDateISO ?? '',
        f.name ?? '',
        f.lender ?? '',
        f.note ?? '',
        f.status,
        ...(f.directors ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(trimmedQuery);
    });

    if (sortOrder === 'asc') {
      return matched;
    }

    return [...matched].sort((a, b) => {
      const aDate = a.parsedDateISO ?? '0000-00-00';
      const bDate = b.parsedDateISO ?? '0000-00-00';
      if (aDate !== bDate) return bDate.localeCompare(aDate);
      return b.id.localeCompare(a.id);
    });
  }, [filings, statusFilter, trimmedQuery, sortOrder]);

  const visibleRows = filtered.slice(0, visibleLimit);
  const nonActiveCount = filings.filter((f) => f.status !== 'active').length;

  return (
    <section
      id="ledger"
      aria-label="Complete filing ledger"
      className="scroll-mt-24 rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] sm:p-7"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.015em] text-slate-950 sm:text-xl">
            Complete Filing Ledger ({filings.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Every raw record sorted chronologically with its cleaning status, normalized date, and converted INR value.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {/* Search Input */}
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder="Search ID, form, director, year..."
              aria-label="Search filings"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div className="grid grid-cols-3 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs sm:inline-flex">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Clean
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('non_active')}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                statusFilter === 'non_active'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Flagged ({nonActiveCount})
            </button>
          </div>

          {/* Sort by Year / Date */}
          <button
            type="button"
            onClick={() => {
              setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
              setVisibleLimit(PAGE_SIZE);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
            title="Toggle chronological order by year"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-slate-500" />
            <span>{sortOrder === 'desc' ? 'Latest First ↓' : 'Oldest First ↑'}</span>
          </button>
        </div>
      </div>

      {/* Empty Search Result */}
      {filtered.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No filings match{' '}
            <span className="break-all font-mono text-blue-700">
              "{query.slice(0, 80)}
              {query.length > 80 ? '…' : ''}"
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try searching by form name (Accounts, Annual return), filing ID (S1081), or director name.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
            className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pr-3">ID</th>
                  <th className="px-3 py-2.5">Form</th>
                  <th className="px-3 py-2.5">Filed Date</th>
                  <th className="px-3 py-2.5">FY</th>
                  <th className="px-3 py-2.5">Key Figures / Details</th>
                  <th className="pl-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map((f) => (
                  <tr
                    key={f.uid}
                    className={
                      f.status === 'active'
                        ? 'transition-colors hover:bg-indigo-50/30'
                        : 'bg-slate-50/70 text-slate-500'
                    }
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-800">
                      {f.id}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {f.form}
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{formatDisplayDate(f.parsedDateISO)}</div>
                      {f.dateFormatUsed === 'dmy' && (
                        <div className="font-mono text-[10px] text-amber-700">
                          Raw: {f.rawFiled}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {f.financialYear}
                      {f.isInferredFY && (
                        <span className="ml-1 text-[10px] text-slate-400" title="Inferred from filing date">
                          (inferred)
                        </span>
                      )}
                    </td>
                    <td className="max-w-md px-3 py-2.5 break-words">
                      {renderDetails(f, displayUnit, fixUnitAnomaly)}
                    </td>
                    <td className="pl-3 py-2.5">
                      <StatusBadge filing={f} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="mt-4 space-y-2.5 md:hidden">
            {visibleRows.map((f) => (
              <div
                key={f.uid}
                className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{f.id}</span>
                    <span className="font-semibold text-slate-800">{f.form}</span>
                  </div>
                  <StatusBadge filing={f} />
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-slate-500">
                  <span>Filed: {formatDisplayDate(f.parsedDateISO)}</span>
                  <span>FY: {f.financialYear}</span>
                </div>
                <div className="mt-1.5 break-words text-slate-700">
                  {renderDetails(f, displayUnit, fixUnitAnomaly)}
                </div>
                {f.statusReason && (
                  <p className="mt-1.5 rounded bg-rose-50 px-2 py-1 text-[11px] text-rose-800">
                    {f.statusReason}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Pagination */}
          {filtered.length > visibleLimit && (
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span>
                Showing {visibleRows.length} of {filtered.length} filings
              </span>
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Load more
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};

const StatusBadge: React.FC<{ filing: NormalizedFiling }> = ({ filing }) => {
  const styles: Record<NormalizedFiling['status'], string> = {
    active: 'bg-emerald-50 text-emerald-800',
    duplicate: 'bg-amber-100 text-amber-900',
    superseded: 'bg-blue-50 text-blue-800',
    flagged: 'bg-rose-100 text-rose-800',
    invalid: 'bg-rose-100 text-rose-900',
  };
  return (
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-center gap-1">
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${styles[filing.status]}`}
        >
          {filing.status}
        </span>
        {filing.hasUnitFix && (
          <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
            Unit Fix
          </span>
        )}
      </div>
      {filing.statusReason && (
        <div className="hidden max-w-[220px] text-[10px] text-slate-500 md:block">
          {filing.statusReason}
        </div>
      )}
    </div>
  );
};

function renderDetails(
  f: NormalizedFiling,
  displayUnit: DisplayUnit,
  fixUnitAnomaly: boolean
): string {
  const formLower = f.form.toLowerCase();
  if (formLower === 'accounts') {
    const rev = fixUnitAnomaly ? f.normalizedRevenueLakhs : f.revenueLakhs;
    const prof = fixUnitAnomaly ? f.normalizedProfitLakhs : f.profitLakhs;
    const notePart = f.note ? ` · "${f.note}"` : '';
    return `Revenue ${formatIndianLakhs(rev, displayUnit)}, Profit ${formatIndianLakhs(
      prof,
      displayUnit
    )} (filed in ${f.unit ?? 'unknown'})${notePart}`;
  }
  if (formLower === 'incorporation') {
    const cap =
      f.capitalLakhs !== undefined
        ? formatExactRupees(f.capitalLakhs * 100_000)
        : '—';
    return `Capital ${cap} · Directors: ${(
      f.directors ?? []
    ).join(', ')}`;
  }
  if (formLower === 'annual return') {
    return `${f.shareholders ?? '—'} shareholders`;
  }
  if (formLower === 'share allotment') {
    const raised =
      f.raisedLakhs !== undefined
        ? formatExactRupees(f.raisedLakhs * 100_000)
        : '—';
    return `${(f.shares ?? 0).toLocaleString('en-IN')} shares · Raised ${raised}`;
  }
  if (formLower === 'loan registered' || formLower === 'loan repaid') {
    const amt =
      f.loanAmountLakhs !== undefined
        ? formatExactRupees(f.loanAmountLakhs * 100_000)
        : '—';
    return `${f.lender ?? 'Unknown'} · ${amt}`;
  }
  if (formLower === 'director left' || formLower === 'director joined') {
    return f.name ?? 'Unnamed director';
  }
  return f.note ?? '—';
}
