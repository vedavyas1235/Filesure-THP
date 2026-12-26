import React from 'react';
import { SlidersHorizontal, Code2 } from 'lucide-react';
import { DisplayUnit } from '../utils/formatters';

interface HeaderProps {
  companyName: string;
  sourceNote?: string;
  yearSpanText: string;
  displayUnit: DisplayUnit;
  onChangeDisplayUnit: (unit: DisplayUnit) => void;
  onOpenTester: () => void;
  isCustomData: boolean;
  isReady: boolean;
  containerMaxClass: string;
}

export const Header: React.FC<HeaderProps> = ({
  companyName,
  sourceNote,
  yearSpanText,
  displayUnit,
  onChangeDisplayUnit,
  onOpenTester,
  isCustomData,
  isReady,
  containerMaxClass,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/88 backdrop-blur-xl no-print">
      <div className={`mx-auto px-4 py-2.5 sm:px-6 sm:py-3.5 lg:px-8 transition-[max-width] duration-300 ${containerMaxClass}`}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Brand + Company Identity */}
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-800 text-xs font-extrabold tracking-tight text-white shadow-sm ring-1 ring-indigo-900/20"
              aria-hidden="true"
            >
              FS
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-indigo-700">
                  FileSure
                </span>
                {yearSpanText && (
                  <>
                    <span className="text-slate-300">/</span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {yearSpanText}
                    </span>
                  </>
                )}
                {sourceNote && !isCustomData && (
                  <span
                    className="rounded-full bg-amber-50/90 px-2 py-0.5 text-[10.5px] font-medium text-amber-800 ring-1 ring-amber-200/70"
                    title={sourceNote}
                  >
                    Sample Data
                  </span>
                )}
                {isCustomData && (
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-medium text-indigo-700 ring-1 ring-indigo-200/70">
                    Custom Input
                  </span>
                )}
              </div>
              <h1
                className="mt-0.5 break-words text-base font-bold tracking-[-0.015em] text-slate-950 sm:text-lg line-clamp-2"
                title={companyName}
              >
                {companyName}
              </h1>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            {isReady && (
              <>
                <nav className="hidden items-center gap-4 mr-2 text-xs font-medium text-slate-500 lg:flex">
                  <a href="#financials" className="transition hover:text-slate-950">
                    Financials
                  </a>
                  <a href="#timeline" className="transition hover:text-slate-950">
                    Timeline
                  </a>
                  <a href="#audit" className="transition hover:text-slate-950">
                    Audit
                  </a>
                  <a href="#ledger" className="transition hover:text-slate-950">
                    Ledger
                  </a>
                </nav>

                <div
                  className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50/80 p-0.5"
                  role="group"
                  aria-label="Currency display unit"
                >
                  <span className="hidden items-center gap-1 px-2 text-[11px] font-medium text-slate-400 sm:inline-flex">
                    <SlidersHorizontal className="h-3 w-3" />
                  </span>
                  {(['auto', 'crores', 'lakhs'] as DisplayUnit[]).map((u) => {
                    const active = displayUnit === u;
                    const label = u === 'auto' ? 'Auto' : u === 'crores' ? 'Cr' : 'Lakhs';
                    return (
                      <button
                        key={u}
                        type="button"
                        onClick={() => onChangeDisplayUnit(u)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200/70'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onOpenTester}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5 text-slate-500" />
              <span>Test JSON</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
