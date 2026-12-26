import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Info,
  CheckCircle2,
  Landmark,
} from 'lucide-react';
import { DataIssue, IssueSeverity, LoanSummary } from '../types/filings';
import { DisplayUnit, formatIndianLakhs } from '../utils/formatters';

interface DataAuditSectionProps {
  issues: DataIssue[];
  loans: LoanSummary[];
  displayUnit: DisplayUnit;
  isLargeDataset?: boolean;
}

export const DataAuditSection: React.FC<DataAuditSectionProps> = ({
  issues,
  loans,
  displayUnit,
  isLargeDataset = false,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');

  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  const filteredIssues =
    severityFilter === 'all'
      ? issues
      : issues.filter((i) => i.severity === severityFilter);

  return (
    <section
      id="audit"
      aria-label="Data problems and handling"
      className="scroll-mt-24 rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] sm:p-7"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.015em] text-slate-950 sm:text-xl">
            Problems Hidden in the Data &amp; How We Handled Them
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Every formatting quirk, restatement, missing gap, and chronological conflict detected—and the rule applied.
          </p>
        </div>

        {/* Severity Filter Pills */}
        {issues.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
            {(
              [
                { key: 'all', label: `All (${issues.length})` },
                { key: 'critical', label: `Critical (${criticalCount})` },
                { key: 'warning', label: `Warnings (${warningCount})` },
                { key: 'info', label: `Notes (${infoCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setSeverityFilter(btn.key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  severityFilter === btn.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Loan Reconciliation Callout (if any loans exist) */}
      {loans.length > 0 && (
        <div className="mt-4 space-y-2.5">
          {loans.map((loan, idx) => (
            <div
              key={`${loan.lender}-${idx}`}
              className={`flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                loan.status === 'disputed'
                  ? 'border-rose-200 bg-rose-50/50'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Landmark
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    loan.status === 'disputed' ? 'text-rose-600' : 'text-slate-600'
                  }`}
                />
                <div className="text-xs sm:text-sm">
                  <div className="font-bold text-slate-900">
                    Loan Reconciliation: {loan.lender} (
                    {formatIndianLakhs(loan.amountLakhs, displayUnit)})
                  </div>
                  <p className="mt-0.5 text-slate-600">{loan.note}</p>
                </div>
              </div>
              <span
                className={`self-start rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide sm:self-center ${
                  loan.status === 'disputed'
                    ? 'bg-rose-100 text-rose-800'
                    : loan.status === 'repaid'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-blue-100 text-blue-800'
                }`}
              >
                {loan.status === 'disputed'
                  ? 'Date Conflict — Unverified'
                  : loan.status === 'repaid'
                  ? 'Repaid'
                  : 'Active Loan'}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Issues List */}
      {issues.length === 0 ? (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <span className="font-semibold">No anomalies detected.</span> All dates, units, and chronological sequences in this payload passed integrity checks.
          </div>
        </div>
      ) : filteredIssues.length === 0 ? (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-500">
          No issues in this severity filter.
        </div>
      ) : (
        <div
          className={`mt-5 grid grid-cols-1 gap-4 ${
            isLargeDataset ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {filteredIssues.map((issue) => (
            <article
              key={issue.id}
              className={`flex flex-col justify-between rounded-xl border p-5 ${severityCardClasses(
                issue.severity
              )}`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {severityIcon(issue.severity)}
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${severityBadgeClasses(
                            issue.severity
                          )}`}
                        >
                          {issue.severity}
                        </span>
                        {issue.financialYear && (
                          <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                            FY {issue.financialYear}
                          </span>
                        )}
                        {issue.affectedIds.map((fid) => (
                          <span
                            key={fid}
                            className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200"
                          >
                            {fid}
                          </span>
                        ))}
                      </div>
                      <h3 className="mt-2 text-[15px] font-bold leading-snug text-slate-900">
                        {issue.title}
                      </h3>
                    </div>
                  </div>
                </div>

                <dl className="mt-3.5 space-y-2.5 text-[13px] leading-relaxed">
                  <div>
                    <dt className="font-semibold text-slate-700">What we found:</dt>
                    <dd className="text-slate-600 break-words">{issue.problem}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">How we handled it:</dt>
                    <dd className="text-slate-800 font-medium break-words">
                      {issue.handling}
                    </dd>
                  </div>
                </dl>
              </div>

              {issue.rawEvidence && (
                <div className="mt-3 rounded-lg bg-slate-900/5 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 break-all">
                  {issue.rawEvidence}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

function severityIcon(severity: IssueSeverity) {
  if (severity === 'critical') {
    return <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />;
  }
  if (severity === 'warning') {
    return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />;
  }
  return <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />;
}

function severityCardClasses(severity: IssueSeverity): string {
  if (severity === 'critical')
    return 'border-slate-200/90 border-l-4 border-l-rose-500 bg-gradient-to-br from-rose-50/35 via-white to-white';
  if (severity === 'warning')
    return 'border-slate-200/90 border-l-4 border-l-amber-500 bg-gradient-to-br from-amber-50/35 via-white to-white';
  return 'border-slate-200/90 border-l-4 border-l-indigo-500 bg-gradient-to-br from-indigo-50/30 via-white to-white';
}

function severityBadgeClasses(severity: IssueSeverity): string {
  if (severity === 'critical') return 'bg-rose-100 text-rose-800';
  if (severity === 'warning') return 'bg-amber-100 text-amber-900';
  return 'bg-blue-100 text-blue-800';
}
