import React, { useEffect, useState } from 'react';
import { X, Upload, RotateCcw, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  createVeryLongStressJSON,
  DEFAULT_FILINGS_JSON,
  EMPTY_FILINGS_JSON,
  EMPTY_RECORDS_JSON,
  WRONG_MALFORMED_JSON,
  WRONG_STRUCTURE_JSON,
} from '../utils/stressTestPresets';
import { parseCompanyFilings } from '../utils/filingsParser';

interface JsonTesterDrawerProps {
  isOpen: boolean;
  currentJson: string;
  onClose: () => void;
  onApplyJson: (jsonText: string, isCustom: boolean) => void;
}

export const JsonTesterDrawer: React.FC<JsonTesterDrawerProps> = ({
  isOpen,
  currentJson,
  onClose,
  onApplyJson,
}) => {
  const [draft, setDraft] = useState(currentJson);

  useEffect(() => {
    if (isOpen) {
      setDraft(currentJson);
    }
  }, [isOpen, currentJson]);

  if (!isOpen) return null;

  const preview = parseCompanyFilings(draft);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Test or load filings JSON"
    >
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Load or Test Filings JSON
            </h2>
            <p className="text-xs text-slate-500">
              Paste your own filings JSON, upload a file, or try edge-case presets (empty, wrong, very long).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close JSON drawer"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Presets */}
        <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Quick Edge-Case Presets
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_FILINGS_JSON)}
              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
            >
              Tarangini (Default)
            </button>
            <button
              type="button"
              onClick={() => setDraft(EMPTY_FILINGS_JSON)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Empty Input
            </button>
            <button
              type="button"
              onClick={() => setDraft(EMPTY_RECORDS_JSON)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              0 Filings Array
            </button>
            <button
              type="button"
              onClick={() => setDraft(WRONG_MALFORMED_JSON)}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
            >
              Wrong: Syntax Error
            </button>
            <button
              type="button"
              onClick={() => setDraft(WRONG_STRUCTURE_JSON)}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
            >
              Wrong: Array Root
            </button>
            <button
              type="button"
              onClick={() => setDraft(createVeryLongStressJSON())}
              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              Very Long (13 yrs, 40+ rows)
            </button>
          </div>
        </div>

        {/* Editor */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload .json file</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div className="text-xs">
              {preview.state === 'ok' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Valid ({preview.rawCount} records · {preview.issues.length} audit note
                  {preview.issues.length === 1 ? '' : 's'})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {preview.errorTitle}
                </span>
              )}
            </div>
          </div>

          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            placeholder='{ "company": "...", "filings": [ ... ] }'
            aria-label="Filings JSON editor"
            className="min-h-[320px] w-full flex-1 resize-none rounded-xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              onApplyJson(DEFAULT_FILINGS_JSON, false);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Tarangini
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyJson(draft, draft !== DEFAULT_FILINGS_JSON);
                onClose();
              }}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 cursor-pointer"
            >
              Apply to Page
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
