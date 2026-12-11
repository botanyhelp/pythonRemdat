import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import type { ChartType, CountryAnalytics, ScaleMode } from '../types';

interface ChartStageProps {
  chartUrl: string;
  country: string;
  scale: ScaleMode;
  chartType: ChartType;
  disasterType: string;
  analytics: CountryAnalytics | null;
  loadingAnalytics: boolean;
}

export function ChartStage({
  chartUrl,
  country,
  scale,
  chartType,
  disasterType,
  analytics,
  loadingAnalytics,
}: ChartStageProps) {
  const [imgLoadedUrl, setImgLoadedUrl] = useState<string>('');
  const [imgError, setImgError] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [expanded, setExpanded] = useState<boolean>(false);

  const effectiveUrl = retryCount > 0 ? `${chartUrl}&_r=${retryCount}` : chartUrl;
  const isChartLoading = imgLoadedUrl !== effectiveUrl && !imgError;

  useEffect(() => {
    setImgError(false);
  }, [effectiveUrl]);

  const summary = analytics?.summary;

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-6">
      {/* Main Rendered Graphic Panel */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {country || 'Select a Country'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              <span>{scale === 'log10' ? 'log₁₀(Killed) per year' : 'Killed per year'}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{disasterType === 'All' ? 'All hazard types' : disasterType}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="capitalize">{chartType} plot</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {expanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Standard View</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Inspect Full Size</span>
              </>
            )}
          </button>
        </div>

        <div className="relative bg-white p-4 sm:p-5 min-h-[340px] flex items-center justify-center">
          {imgError ? (
            <div className="py-12 px-6 text-center max-w-md">
              <p className="text-sm font-semibold text-slate-900">
                Unable to render chart graphic
              </p>
              <p className="mt-1 text-xs text-slate-500">
                The FastAPI charting endpoint did not return an image for {country}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setImgError(false);
                  setRetryCount((c) => c + 1);
                }}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry Chart Render</span>
              </button>
            </div>
          ) : (
            <>
              {isChartLoading && (
                <div
                  role="status"
                  aria-live="polite"
                  className="absolute inset-0 z-10 bg-white/75 backdrop-blur-[1px] flex items-center justify-center"
                >
                  <div className="flex items-center gap-2.5 px-4 py-2 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-700">
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-blue-700 border-t-transparent animate-spin" />
                    <span>Rendering Matplotlib graphic...</span>
                  </div>
                </div>
              )}

              {country && (
                <img
                  src={effectiveUrl}
                  alt={`Annual disaster fatalities chart for ${country} (${scale === 'log10' ? 'log10 scale' : 'linear scale'})`}
                  referrerPolicy="no-referrer"
                  onLoad={() => setImgLoadedUrl(effectiveUrl)}
                  onError={() => setImgError(true)}
                  className={`w-full h-auto block transition-opacity duration-200 ${
                    isChartLoading ? 'opacity-40' : 'opacity-100'
                  }`}
                />
              )}
            </>
          )}
        </div>
      </section>

      {/* Full-size lightbox inspect modal */}
      {expanded && !imgError && country && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full-resolution chart for ${country}`}
          className="fixed inset-0 z-50 bg-slate-950/75 p-4 sm:p-8 flex items-center justify-center"
          onClick={() => setExpanded(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg max-w-6xl w-full max-h-[92vh] overflow-auto p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-3 mb-4 border-b border-slate-200">
              <span className="text-sm font-semibold text-slate-900">
                {country} — High-Resolution Inspection
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                Close
              </button>
            </div>
            <img
              src={effectiveUrl}
              alt={`Expanded annual disaster fatalities chart for ${country}`}
              referrerPolicy="no-referrer"
              className="w-full h-auto block"
            />
          </div>
        </div>
      )}

      {/* 4-Column Empirical KPI Strip */}
      <section aria-label="Country summary statistics" className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Total Fatalities</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loadingAnalytics || !summary ? '—' : summary.total_killed.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-slate-400">killed</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {summary && summary.total_killed > 0
              ? `log₁₀ = ${Math.log10(summary.total_killed).toFixed(2)}`
              : 'No fatalities recorded'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Peak Fatality Year</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loadingAnalytics || !summary ? '—' : summary.peak_year ?? 'None'}
            </span>
            {summary?.peak_year && (
              <span className="text-xs font-mono text-red-700">max</span>
            )}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {summary?.peak_year
              ? `${summary.peak_killed.toLocaleString()} killed`
              : '0 peak deaths'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Active Fatal Years</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loadingAnalytics || !summary ? '—' : summary.years_with_fatalities}
            </span>
            <span className="text-xs font-mono text-slate-400">
              / {summary ? summary.years_with_events : '—'} yrs
            </span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {summary?.min_year && summary?.max_year
              ? `${summary.min_year}–${summary.max_year} span`
              : 'No span'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Median Fatal Year</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
              {loadingAnalytics || !summary
                ? '—'
                : summary.median_annual_killed.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-slate-400">killed/yr</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {summary ? `${summary.total_events.toLocaleString()} recorded events` : '—'}
          </div>
        </div>
      </section>
    </div>
  );
}
