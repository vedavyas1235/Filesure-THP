import React from 'react';
import { FileWarning, FileQuestion, RotateCcw, Code2 } from 'lucide-react';
import { CompanyParseResult } from '../types/filings';

interface EmptyOrErrorStateProps {
  data: CompanyParseResult;
  onResetDefault: () => void;
  onOpenTester: () => void;
}

export const EmptyOrErrorState: React.FC<EmptyOrErrorStateProps> = ({
  data,
  onResetDefault,
  onOpenTester,
}) => {
  const isError = data.state === 'error';

  return (
    <div className="mx-auto max-w-2xl py-10">
      <div
        className={`rounded-2xl border p-6 text-center shadow-xs sm:p-8 ${
          isError
            ? 'border-rose-200 bg-white'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
            isError ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {isError ? (
            <FileWarning className="h-6 w-6" />
          ) : (
            <FileQuestion className="h-6 w-6" />
          )}
        </div>

        <h2 className="mt-4 text-xl font-bold text-slate-900">
          {data.errorTitle ?? (isError ? 'Invalid Filings Input' : 'Nothing to Display')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 break-words">
          {data.errorMessage}
        </p>

        {data.errorHint && (
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-left font-mono text-xs text-slate-700 ring-1 ring-slate-200/80">
            <span className="font-sans font-semibold text-slate-900">Hint: </span>
            {data.errorHint}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onResetDefault}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Restore Tarangini Sample
          </button>
          <button
            type="button"
            onClick={onOpenTester}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Code2 className="h-4 w-4" />
            Edit JSON Input
          </button>
        </div>
      </div>
    </div>
  );
};
