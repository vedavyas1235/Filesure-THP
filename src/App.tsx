import { useMemo, useState } from 'react';
import { Header } from './components/Header';
import { ExecutiveBrief } from './components/ExecutiveBrief';
import { FinancialChartSection } from './components/FinancialChartSection';
import { StoryTimeline } from './components/StoryTimeline';
import { DataAuditSection } from './components/DataAuditSection';
import { FilingsLedger } from './components/FilingsLedger';
import { JsonTesterDrawer } from './components/JsonTesterDrawer';
import { EmptyOrErrorState } from './components/EmptyOrErrorState';
import { AiAnalystDrawer } from './components/AiAnalystDrawer';
import { parseCompanyFilings } from './utils/filingsParser';
import { DisplayUnit } from './utils/formatters';
import { DEFAULT_FILINGS_JSON } from './utils/stressTestPresets';

export function App() {
  const [rawJson, setRawJson] = useState<string>(DEFAULT_FILINGS_JSON);
  const [isCustomData, setIsCustomData] = useState(false);
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>('auto');
  const [fixUnitAnomaly, setFixUnitAnomaly] = useState(true);
  const [isTesterOpen, setIsTesterOpen] = useState(false);

  const parsed = useMemo(() => parseCompanyFilings(rawJson), [rawJson]);

  const yearSpanText = useMemo(() => {
    if (parsed.years.length === 0) return '';
    const first = parsed.years[0].financialYear;
    const last = parsed.years[parsed.years.length - 1].financialYear;
    return first === last
      ? `FY ${first}`
      : `FY ${first} – ${last}`;
  }, [parsed.years]);

  const handleResetDefault = () => {
    setRawJson(DEFAULT_FILINGS_JSON);
    setIsCustomData(false);
  };

  const isReady = parsed.state === 'ok';
  const isLargeDataset = isReady && (parsed.years.length > 12 || parsed.rawCount > 25);
  const containerMaxClass = isLargeDataset ? 'max-w-[1440px]' : 'max-w-5xl';

  return (
    <div className="min-h-screen bg-[#f4f6fa] bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.06),_transparent_55%)] text-slate-900 flex flex-col">
      <Header
        companyName={parsed.companyName}
        sourceNote={parsed.sourceNote}
        yearSpanText={yearSpanText}
        displayUnit={displayUnit}
        onChangeDisplayUnit={setDisplayUnit}
        onOpenTester={() => setIsTesterOpen(true)}
        isCustomData={isCustomData}
        isReady={isReady}
        containerMaxClass={containerMaxClass}
      />

      <main className={`mx-auto w-full flex-1 px-4 py-7 sm:px-6 lg:px-8 sm:py-10 transition-[max-width] duration-300 ${containerMaxClass}`}>
        {parsed.state !== 'ok' ? (
          <EmptyOrErrorState
            data={parsed}
            onResetDefault={handleResetDefault}
            onOpenTester={() => setIsTesterOpen(true)}
          />
        ) : (
          <div className="space-y-8 sm:space-y-10">
            <ExecutiveBrief
              data={parsed}
              displayUnit={displayUnit}
              fixUnitAnomaly={fixUnitAnomaly}
            />

            <FinancialChartSection
              years={parsed.years}
              displayUnit={displayUnit}
              fixUnitAnomaly={fixUnitAnomaly}
              onToggleFixUnitAnomaly={setFixUnitAnomaly}
            />

            <StoryTimeline
              chapters={parsed.chapters}
              displayUnit={displayUnit}
              fixUnitAnomaly={fixUnitAnomaly}
            />

            <DataAuditSection
              issues={parsed.issues}
              loans={parsed.loans}
              displayUnit={displayUnit}
              isLargeDataset={isLargeDataset}
            />

            <FilingsLedger
              filings={parsed.filings}
              displayUnit={displayUnit}
              fixUnitAnomaly={fixUnitAnomaly}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200/75 bg-white pt-6 pb-20 sm:py-6 text-xs text-slate-500 no-print">
        <div className={`mx-auto flex flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6 lg:px-8 ${containerMaxClass}`}>
          <p className="text-center sm:text-left">
            {parsed.sourceNote || 'Corporate filings intelligence built for CAs, lawyers, and business owners.'}
          </p>
          <button
            type="button"
            onClick={() => setIsTesterOpen(true)}
            className="font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-950 cursor-pointer"
          >
            Test empty, wrong, or long JSON inputs
          </button>
        </div>
      </footer>

      <JsonTesterDrawer
        isOpen={isTesterOpen}
        currentJson={rawJson}
        onClose={() => setIsTesterOpen(false)}
        onApplyJson={(nextJson, customFlag) => {
          setRawJson(nextJson);
          setIsCustomData(customFlag);
        }}
      />

      <AiAnalystDrawer
        data={parsed}
        fixUnitAnomaly={fixUnitAnomaly}
        displayUnit={displayUnit}
      />
    </div>
  );
}

export default App;
