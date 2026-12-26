import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle, Maximize2, RefreshCw, X } from 'lucide-react';
import { YearFinancials } from '../types/filings';
import {
  DisplayUnit,
  formatDisplayDate,
  formatIndianLakhs,
  formatPercent,
} from '../utils/formatters';

interface FinancialChartSectionProps {
  years: YearFinancials[];
  displayUnit: DisplayUnit;
  fixUnitAnomaly: boolean;
  onToggleFixUnitAnomaly: (next: boolean) => void;
}

type ChartFocus = 'both' | 'profit';

export const FinancialChartSection: React.FC<FinancialChartSectionProps> = ({
  years,
  displayUnit,
  fixUnitAnomaly,
  onToggleFixUnitAnomaly,
}) => {
  const [chartFocus, setChartFocus] = useState<ChartFocus>('both');
  const [isEnlarged, setIsEnlarged] = useState(false);
  const inlineChartRef = useRef<HTMLDivElement | null>(null);
  const enlargedChartRef = useRef<HTMLDivElement | null>(null);
  const anomalyYears = years.filter((y) => y.hasUnitAnomaly);
  const hasAnyUnitAnomaly = anomalyYears.length > 0;
  const firstAnomaly = anomalyYears[0];

  useEffect(() => {
    const attachWheelHorizontal = (el: HTMLDivElement | null) => {
      if (!el) return () => {};
      const onWheel = (e: WheelEvent) => {
        if (el.scrollWidth <= el.clientWidth + 2) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta === 0) return;
        e.preventDefault();
        el.scrollLeft += delta;
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    };

    const detachInline = attachWheelHorizontal(inlineChartRef.current);
    const detachEnlarged = isEnlarged
      ? attachWheelHorizontal(enlargedChartRef.current)
      : () => {};

    return () => {
      detachInline();
      detachEnlarged();
    };
  }, [isEnlarged, years.length]);

  useEffect(() => {
    if (!isEnlarged) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsEnlarged(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEnlarged]);

  // Default selected year to latest populated year
  const defaultSelected = useMemo(() => {
    const rev = [...years].reverse().find((y) => !y.isMissingAccounts);
    return rev?.financialYear ?? years[0]?.financialYear ?? '';
  }, [years]);

  const [selectedFY, setSelectedFY] = useState<string>(defaultSelected);

  const activeFY = years.some((y) => y.financialYear === selectedFY)
    ? selectedFY
    : defaultSelected;

  const getRev = (y: YearFinancials) =>
    y.isMissingAccounts
      ? null
      : fixUnitAnomaly
      ? y.normalizedRevenueLakhs
      : y.rawRevenueLakhs;

  const getProf = (y: YearFinancials) =>
    y.isMissingAccounts
      ? null
      : fixUnitAnomaly
      ? y.normalizedProfitLakhs
      : y.rawProfitLakhs;

  // Compute chart domain
  const { minVal, maxVal } = useMemo(() => {
    let min = 0;
    let max = 10;
    for (const y of years) {
      const r = getRev(y);
      const p = getProf(y);
      if (chartFocus === 'both' && r !== null) {
        max = Math.max(max, r);
        min = Math.min(min, r);
      }
      if (p !== null) {
        max = Math.max(max, p);
        min = Math.min(min, p);
      }
    }
    const padTop = max * 0.14 || 10;
    const padBottom = min < 0 ? Math.abs(min) * 0.25 : 0;
    return { minVal: min - padBottom, maxVal: max + padTop };
  }, [years, chartFocus, fixUnitAnomaly]);

  const svgHeight = 270;
  const padTopPx = 24;
  const padBottomPx = 42;
  const padLeftPx = 64;
  const padRightPx = 20;
  const plotHeight = svgHeight - padTopPx - padBottomPx;
  const colWidth = 76;
  const svgWidth = Math.max(560, padLeftPx + padRightPx + years.length * colWidth);

  const range = maxVal - minVal || 1;
  const yToPx = (val: number) =>
    padTopPx + ((maxVal - val) / range) * plotHeight;
  const zeroY = yToPx(0);

  // Build clean Y ticks that never collide with the zero line
  const yTicks = useMemo(() => {
    const candidates = [maxVal * 0.88, maxVal * 0.44, 0];
    if (minVal < -1) {
      const negTick = minVal * 0.8;
      if (Math.abs(yToPx(negTick) - zeroY) >= 18) {
        candidates.push(negTick);
      }
    }
    return candidates;
  }, [minVal, maxVal, zeroY]);

  const selectedYearObj = years.find((y) => y.financialYear === activeFY);
  const selectedIdx = years.findIndex((y) => y.financialYear === activeFY);
  const prevPopulated = useMemo(() => {
    for (let i = selectedIdx - 1; i >= 0; i--) {
      if (!years[i].isMissingAccounts) return years[i];
    }
    return null;
  }, [years, selectedIdx]);

  if (years.length === 0) {
    return null;
  }

  const renderChartSvg = (
    idSuffix: string,
    style: React.CSSProperties,
    ariaLabel: string
  ) => (
    <svg
      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
      style={style}
      className="select-none"
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={`revGrad${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
        <linearGradient id={`profGrad${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={`lossGrad${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#BE123C" />
        </linearGradient>
        <pattern
          id={`missingHatch${idSuffix}`}
          width="8"
          height="8"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <line x1="0" y1="0" x2="0" y2="8" stroke="#CBD5E1" strokeWidth="2" />
        </pattern>
      </defs>

      {yTicks.map((tick, idx) => {
        const py = yToPx(tick);
        const isZero = Math.abs(tick) < 0.001;
        return (
          <g key={idx}>
            <line
              x1={padLeftPx}
              x2={svgWidth - padRightPx}
              y1={py}
              y2={py}
              stroke={isZero ? '#94A3B8' : '#E2E8F0'}
              strokeWidth={isZero ? 1.5 : 1}
              strokeDasharray={isZero ? undefined : '3 3'}
            />
            <text
              x={padLeftPx - 8}
              y={py + 4}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-medium tabular-nums"
            >
              {isZero
                ? '₹0'
                : formatIndianLakhs(tick, displayUnit, { compact: true })}
            </text>
          </g>
        );
      })}

      {years.map((yr, idx) => {
        const groupCenterX = padLeftPx + idx * colWidth + colWidth / 2;
        const isSelected = yr.financialYear === activeFY;
        const rev = getRev(yr);
        const prof = getProf(yr);

        return (
          <g
            key={`${idSuffix}-${yr.financialYear}`}
            className="cursor-pointer"
            onClick={() => setSelectedFY(yr.financialYear)}
            onMouseEnter={() => setSelectedFY(yr.financialYear)}
          >
            <rect
              x={groupCenterX - colWidth / 2 + 4}
              y={padTopPx - 8}
              width={colWidth - 8}
              height={plotHeight + 16}
              rx={8}
              fill={isSelected ? '#EEF2FF' : 'transparent'}
            />

            {yr.isMissingAccounts ? (
              <>
                <rect
                  x={groupCenterX - 16}
                  y={padTopPx + 10}
                  width={32}
                  height={Math.max(20, zeroY - padTopPx - 10)}
                  rx={5}
                  fill={`url(#missingHatch${idSuffix})`}
                  stroke="#94A3B8"
                  strokeDasharray="4 3"
                  strokeWidth={1.2}
                />
                <text
                  x={groupCenterX}
                  y={padTopPx + 4}
                  textAnchor="middle"
                  className="fill-amber-700 text-[9px] font-bold"
                >
                  MISSING
                </text>
              </>
            ) : (
              <>
                {chartFocus === 'both' && rev !== null && (
                  <rect
                    x={groupCenterX - 20}
                    y={Math.min(zeroY, yToPx(rev))}
                    width={20}
                    height={Math.max(2, Math.abs(zeroY - yToPx(rev)))}
                    rx={4.5}
                    fill={`url(#revGrad${idSuffix})`}
                    fillOpacity={yr.hasUnitAnomaly && fixUnitAnomaly ? 0.78 : 0.94}
                    stroke={
                      yr.hasUnitAnomaly
                        ? fixUnitAnomaly
                          ? '#D97706'
                          : '#E11D48'
                        : 'none'
                    }
                    strokeWidth={yr.hasUnitAnomaly ? 1.8 : 0}
                    strokeDasharray={yr.hasUnitAnomaly && fixUnitAnomaly ? '3 2' : undefined}
                  />
                )}

                {prof !== null && (
                  <rect
                    x={chartFocus === 'both' ? groupCenterX + 3 : groupCenterX - 13}
                    y={prof >= 0 ? yToPx(prof) : zeroY}
                    width={chartFocus === 'both' ? 17 : 26}
                    height={Math.max(3, Math.abs(yToPx(prof) - zeroY))}
                    rx={4.5}
                    fill={`url(#${prof >= 0 ? 'profGrad' : 'lossGrad'}${idSuffix})`}
                  />
                )}

                {chartFocus === 'profit' && prof !== null && (
                  <text
                    x={groupCenterX}
                    y={prof >= 0 ? yToPx(prof) - 6 : yToPx(prof) + 12}
                    textAnchor="middle"
                    className={`text-[9.5px] font-semibold tabular-nums ${
                      prof >= 0 ? 'fill-emerald-800' : 'fill-rose-700'
                    }`}
                  >
                    {formatIndianLakhs(prof, displayUnit, { compact: true })}
                  </text>
                )}

                {yr.hasUnitAnomaly && chartFocus === 'both' && (
                  <text
                    x={groupCenterX - 10}
                    y={Math.min(zeroY, yToPx(rev ?? 0)) - 6}
                    textAnchor="middle"
                    className={`text-[9px] font-bold ${
                      fixUnitAnomaly ? 'fill-amber-700' : 'fill-rose-700'
                    }`}
                  >
                    {fixUnitAnomaly ? 'UNIT FIX' : 'TYPO?'}
                  </text>
                )}
                {yr.isRevised && !yr.hasUnitAnomaly && chartFocus === 'both' && (
                  <text
                    x={groupCenterX - 10}
                    y={Math.min(zeroY, yToPx(rev ?? 0)) - 6}
                    textAnchor="middle"
                    className="fill-blue-700 text-[9px] font-bold"
                  >
                    REV
                  </text>
                )}
              </>
            )}

            <text
              x={groupCenterX}
              y={svgHeight - 16}
              textAnchor="middle"
              className={`text-[10.5px] tabular-nums ${
                isSelected
                  ? 'fill-slate-900 font-bold'
                  : yr.isMissingAccounts
                  ? 'fill-amber-700 font-semibold'
                  : 'fill-slate-600 font-medium'
              }`}
            >
              {yr.financialYear}
            </text>
          </g>
        );
      })}
    </svg>
  );

  return (
    <section
      id="financials"
      aria-label="Revenue and profit performance"
      className="scroll-mt-24 rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] sm:p-7"
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.015em] text-slate-950 sm:text-xl">
            How Revenue &amp; Profit Changed
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Normalized from rupees, lakhs, and crores. Tap or hover any year to inspect figures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Focus Toggle */}
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            role="group"
            aria-label="Chart focus"
          >
            <button
              type="button"
              onClick={() => setChartFocus('both')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                chartFocus === 'both'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Revenue &amp; Profit
            </button>
            <button
              type="button"
              onClick={() => setChartFocus('profit')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                chartFocus === 'profit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Profit / Loss Focus
            </button>
          </div>

          {/* Unit Anomaly Toggle (Dynamic for any anomaly year) */}
          {hasAnyUnitAnomaly && firstAnomaly && (
            <button
              type="button"
              onClick={() => onToggleFixUnitAnomaly(!fixUnitAnomaly)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                fixUnitAnomaly
                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100/80'
                  : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100/80'
              }`}
              title={`Toggle between normalized crores correction and literal as-filed lakhs for FY ${firstAnomaly.financialYear}`}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {fixUnitAnomaly
                  ? `FY ${firstAnomaly.financialYear} Unit Fix: ON (${formatIndianLakhs(firstAnomaly.normalizedRevenueLakhs, 'crores')})`
                  : `FY ${firstAnomaly.financialYear} Unit Fix: OFF (Raw ${formatIndianLakhs(firstAnomaly.rawRevenueLakhs, 'lakhs')})`}
              </span>
            </button>
          )}

          {/* Enlarge Chart Button */}
          <button
            type="button"
            onClick={() => setIsEnlarged(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
            title="Enlarge chart to full monitor view"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-500" />
            <span>Enlarge</span>
          </button>
        </div>
      </div>

      {/* Interactive Selected Year Inspector */}
      {selectedYearObj && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100/90 bg-gradient-to-r from-slate-900/[0.025] to-indigo-50/55 px-3.5 py-2.5 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-gradient-to-r from-slate-950 to-indigo-950 px-2 py-0.5 font-mono text-xs font-semibold text-white">
              FY {selectedYearObj.financialYear}
            </span>
            {selectedYearObj.isMissingAccounts ? (
              <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                <HelpCircle className="h-3.5 w-3.5" />
                No Accounts filing on record for this year
              </span>
            ) : (
              <>
                <span className="font-semibold text-slate-900 tabular-nums">
                  Rev: {formatIndianLakhs(getRev(selectedYearObj), displayUnit)}
                </span>
                <span className="hidden text-slate-300 sm:inline">|</span>
                <span
                  className={`font-semibold tabular-nums ${
                    (getProf(selectedYearObj) ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {(getProf(selectedYearObj) ?? 0) < 0 ? 'Loss' : 'Profit'}:{' '}
                  {formatIndianLakhs(getProf(selectedYearObj), displayUnit)}
                </span>
                {getRev(selectedYearObj) && getProf(selectedYearObj) !== null && (
                  <>
                    <span className="hidden text-slate-300 sm:inline">|</span>
                    <span className="text-slate-600 tabular-nums">
                      Margin:{' '}
                      {formatPercent(
                        ((getProf(selectedYearObj) as number) /
                          (getRev(selectedYearObj) as number)) *
                          100
                      )}
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {selectedYearObj.isRevised && (
              <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                <RefreshCw className="h-3 w-3" />
                Revised ({selectedYearObj.authoritativeFilingId})
              </span>
            )}
            {selectedYearObj.hasUnitAnomaly && (
              <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                {fixUnitAnomaly ? 'Corrected: lakhs → crores' : 'As-filed literal: lakhs'}
              </span>
            )}
            {prevPopulated && !selectedYearObj.isMissingAccounts && getRev(prevPopulated) && (
              <span className="tabular-nums">
                YoY Rev:{' '}
                <strong className="text-slate-800">
                  {formatPercent(
                    (((getRev(selectedYearObj) ?? 0) - (getRev(prevPopulated) ?? 0)) /
                      (getRev(prevPopulated) as number)) *
                      100,
                    true
                  )}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* SVG Responsive / Horizontally Scrollable Chart */}
      <div className="mt-4">
        {years.length > 12 && (
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Showing {years.length} financial years — scroll horizontally or click Enlarge</span>
            <span className="font-mono">← Scroll →</span>
          </div>
        )}
        <div ref={inlineChartRef} className="overflow-x-auto pb-2">
          {renderChartSvg(
            'Inline',
            {
              width: years.length > 12 ? `${svgWidth}px` : '100%',
              minWidth: years.length > 12 ? `${svgWidth}px` : '540px',
              height: '276px',
            },
            'Year by year revenue and profit bar chart'
          )}
        </div>
      </div>

      {/* Enlarged Full-Monitor Chart Modal */}
      {isEnlarged && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-6 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged revenue and profit chart"
        >
          <div className="flex max-h-[92vh] w-full max-w-[96vw] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-950">
                  Revenue &amp; Profit — Expanded View ({years.length} Financial Years)
                </h3>
                <p className="text-xs text-slate-500">
                  Tap or hover any year column to inspect figures. Press Esc or Close to return.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setChartFocus('both')}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      chartFocus === 'both' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Revenue &amp; Profit
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartFocus('profit')}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      chartFocus === 'profit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Profit / Loss Focus
                  </button>
                </div>
                {hasAnyUnitAnomaly && firstAnomaly && (
                  <button
                    type="button"
                    onClick={() => onToggleFixUnitAnomaly(!fixUnitAnomaly)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      fixUnitAnomaly
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-rose-300 bg-rose-50 text-rose-800'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>
                      {fixUnitAnomaly
                        ? `FY ${firstAnomaly.financialYear} Unit Fix: ON`
                        : `FY ${firstAnomaly.financialYear} Unit Fix: OFF`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsEnlarged(false)}
                  aria-label="Close enlarged chart"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {selectedYearObj && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3.5 py-2 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                    FY {selectedYearObj.financialYear}
                  </span>
                  {selectedYearObj.isMissingAccounts ? (
                    <span className="font-medium text-amber-800">No Accounts filing on record</span>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        Rev: {formatIndianLakhs(getRev(selectedYearObj), displayUnit)}
                      </span>
                      <span className="text-slate-300">|</span>
                      <span
                        className={`font-semibold tabular-nums ${
                          (getProf(selectedYearObj) ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {(getProf(selectedYearObj) ?? 0) < 0 ? 'Loss' : 'Profit'}:{' '}
                        {formatIndianLakhs(getProf(selectedYearObj), displayUnit)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            <div ref={enlargedChartRef} className="mt-4 flex-1 overflow-x-auto pb-2">
              {renderChartSvg(
                'Lg',
                {
                  width: years.length > 14 ? `${svgWidth}px` : '100%',
                  minWidth: years.length > 14 ? `${svgWidth}px` : '700px',
                  height: '420px',
                },
                'Enlarged revenue and profit bar chart'
              )}
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
        {chartFocus === 'both' && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-gradient-to-b from-blue-600 to-indigo-900" />
            Revenue
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-gradient-to-b from-emerald-500 to-emerald-700" />
          Net Profit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-gradient-to-b from-rose-500 to-rose-700" />
          Net Loss
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-slate-400 bg-slate-200" />
          Missing Filing Year
        </span>
        {hasAnyUnitAnomaly && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border-2 border-dashed border-amber-600 bg-indigo-500/80" />
            Unit-Normalized Year
          </span>
        )}
      </div>

      {/* Desktop Table */}
      <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200/80 md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="py-2.5 pl-4 pr-3">Financial Year</th>
              <th className="px-3 py-2.5 text-right">Revenue</th>
              <th className="px-3 py-2.5 text-right">YoY</th>
              <th className="px-3 py-2.5 text-right">Profit / Loss</th>
              <th className="px-3 py-2.5 text-right">Margin</th>
              <th className="pl-3 py-2.5">Filing &amp; Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {years.map((yr, idx) => {
              const rev = getRev(yr);
              const prof = getProf(yr);
              let prevPop: YearFinancials | null = null;
              for (let j = idx - 1; j >= 0; j--) {
                if (!years[j].isMissingAccounts) {
                  prevPop = years[j];
                  break;
                }
              }
              const prevRev = prevPop ? getRev(prevPop) : null;
              const yoy =
                rev !== null && prevRev !== null && prevRev > 0
                  ? ((rev - prevRev) / prevRev) * 100
                  : null;
              const margin =
                rev !== null && prof !== null && rev > 0 ? (prof / rev) * 100 : null;

              return (
                <tr
                  key={yr.financialYear}
                  onClick={() => setSelectedFY(yr.financialYear)}
                  className={`cursor-pointer transition-colors ${
                    yr.financialYear === activeFY
                      ? 'bg-indigo-50/45'
                      : yr.isMissingAccounts
                      ? 'bg-amber-50/30 hover:bg-amber-50/50'
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-3 font-mono text-xs font-semibold text-slate-900">
                    FY {yr.financialYear}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                    {yr.isMissingAccounts ? (
                      <span className="font-normal text-amber-700">Missing</span>
                    ) : (
                      formatIndianLakhs(rev, displayUnit)
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {yoy !== null ? (
                      <span
                        className={`font-medium ${
                          yoy >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatPercent(yoy, true)}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                      (prof ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {yr.isMissingAccounts
                      ? '—'
                      : formatIndianLakhs(prof, displayUnit)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                    {yr.isMissingAccounts ? '—' : formatPercent(margin)}
                  </td>
                  <td className="pl-3 py-2.5 text-xs text-slate-600">
                    {yr.isMissingAccounts ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                        No Accounts filed
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-slate-700">
                          {yr.authoritativeFilingId}
                        </span>
                        <span className="text-slate-400">
                          ({formatDisplayDate(yr.filedDateISO)})
                        </span>
                        {yr.isRevised && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                            Revised from {yr.supersededFilingId}
                          </span>
                        )}
                        {yr.hasUnitAnomaly && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">
                            {fixUnitAnomaly ? 'Crores normalized' : 'Raw lakhs'}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="mt-4 space-y-2.5 md:hidden">
        {years.map((yr) => {
          const rev = getRev(yr);
          const prof = getProf(yr);
          const margin =
            rev !== null && prof !== null && rev > 0 ? (prof / rev) * 100 : null;

          return (
            <div
              key={yr.financialYear}
              onClick={() => setSelectedFY(yr.financialYear)}
              className={`rounded-xl border p-3.5 ${
                yr.isMissingAccounts
                  ? 'border-amber-200 bg-amber-50/40'
                  : yr.financialYear === activeFY
                  ? 'border-blue-300 bg-blue-50/30'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-slate-900">
                  FY {yr.financialYear}
                </span>
                {yr.isMissingAccounts ? (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    Missing Accounts
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-slate-500">
                    {yr.authoritativeFilingId} · {formatDisplayDate(yr.filedDateISO)}
                  </span>
                )}
              </div>

              {!yr.isMissingAccounts && (
                <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-500">Revenue</div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {formatIndianLakhs(rev, displayUnit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Profit / Loss</div>
                    <div
                      className={`font-bold tabular-nums ${
                        (prof ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatIndianLakhs(prof, displayUnit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Margin</div>
                    <div className="font-semibold text-slate-700 tabular-nums">
                      {formatPercent(margin)}
                    </div>
                  </div>
                </div>
              )}

              {(yr.isRevised || yr.hasUnitAnomaly) && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                  {yr.isRevised && (
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                      Revised (supersedes {yr.supersededFilingId})
                    </span>
                  )}
                  {yr.hasUnitAnomaly && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">
                      {fixUnitAnomaly ? 'Unit fixed: lakhs → crores' : 'Raw lakhs shown'}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
