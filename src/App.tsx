import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChartStage } from './components/ChartStage';
import { CloudRunPanel } from './components/CloudRunPanel';
import { ControlPanel } from './components/ControlPanel';
import { DataTables } from './components/DataTables';
import { TopBar } from './components/TopBar';
import type {
  ChartType,
  CountryAnalytics,
  CountrySummary,
  HealthInfo,
  ScaleMode,
} from './types';

export function App() {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [countries, setCountries] = useState<CountrySummary[]>([]);
  const [countryQuery, setCountryQuery] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [scale, setScale] = useState<ScaleMode>('log10');
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [disasterType, setDisasterType] = useState<string>('All');
  const [showTrend, setShowTrend] = useState<boolean>(true);

  const [analytics, setAnalytics] = useState<CountryAnalytics | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [loadingBoot, setLoadingBoot] = useState<boolean>(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(false);
  const [reloading, setReloading] = useState<boolean>(false);
  const [cacheVersion, setCacheVersion] = useState<number>(0);

  const loadBootstrap = useCallback(async () => {
    setLoadingBoot(true);
    setBootError(null);
    try {
      const [healthRes, countriesRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/countries'),
      ]);
      if (!healthRes.ok || !countriesRes.ok) {
        throw new Error('FastAPI backend returned an unexpected response.');
      }
      const healthData: HealthInfo = await healthRes.json();
      const countriesPayload: { countries: CountrySummary[] } = await countriesRes.json();
      setHealth(healthData);
      setCountries(countriesPayload.countries);

      setSelectedCountry((prev) => {
        if (prev && countriesPayload.countries.some((c) => c.name === prev)) {
          return prev;
        }
        const preferred = countriesPayload.countries.find(
          (c) => c.name === 'United States',
        );
        return preferred?.name ?? countriesPayload.countries[0]?.name ?? '';
      });
    } catch (err) {
      setBootError(
        err instanceof Error ? err.message : 'Unable to connect to FastAPI backend.',
      );
    } finally {
      setLoadingBoot(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Reset disaster type filter when switching countries
  const handleSelectCountry = (nextCountry: string) => {
    setSelectedCountry(nextCountry);
    setDisasterType('All');
  };

  useEffect(() => {
    if (!selectedCountry) return;
    let cancelled = false;
    setLoadingAnalytics(true);

    const params = new URLSearchParams({ disaster_type: disasterType });
    fetch(`/api/country/${encodeURIComponent(selectedCountry)}?${params.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load country analytics.');
        return res.json();
      })
      .then((data: CountryAnalytics) => {
        if (!cancelled) {
          setAnalytics(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAnalytics(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingAnalytics(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCountry, disasterType, cacheVersion]);

  const handleReloadDataset = async () => {
    setReloading(true);
    try {
      const res = await fetch('/api/reload', { method: 'POST' });
      if (res.ok) {
        await loadBootstrap();
        setCacheVersion((v) => v + 1);
      }
    } finally {
      setReloading(false);
    }
  };

  const chartUrl = useMemo(() => {
    if (!selectedCountry) return '';
    const params = new URLSearchParams({
      country: selectedCountry,
      scale,
      chart_type: chartType,
      disaster_type: disasterType,
      show_trend: String(showTrend),
      dpi: '150',
      v: String(cacheVersion),
    });
    return `/api/chart?${params.toString()}`;
  }, [selectedCountry, scale, chartType, disasterType, showTrend, cacheVersion]);

  const downloadHref = useMemo(() => {
    if (!selectedCountry) return '#';
    const params = new URLSearchParams({
      country: selectedCountry,
      scale,
      chart_type: chartType,
      disaster_type: disasterType,
      show_trend: String(showTrend),
      dpi: '300',
      download: 'true',
    });
    return `/api/chart?${params.toString()}`;
  }, [selectedCountry, scale, chartType, disasterType, showTrend]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar downloadHref={downloadHref} selectedCountry={selectedCountry} />

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        {/* Compact Scientific Page Header */}
        <section id="chart-studio" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Historical Disaster Fatalities by Country
            </h1>
            <p className="mt-2 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
              Select any country from the in-memory{' '}
              <span className="font-mono text-xs text-slate-800">Remdat.json</span> dataset to
              generate annual fatality graphics in linear or{' '}
              <span className="font-mono text-xs text-slate-800">log₁₀(Killed)</span> scale
              via Python FastAPI, Matplotlib, Seaborn, and Pillow.
            </p>
            {health && (
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  {health.total_records.toLocaleString()} records loaded in memory
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {health.country_count} countries
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {health.year_range[0]}–{health.year_range[1]}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Source:{' '}
                  <a
                    href={health.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-700 hover:underline underline-offset-2"
                  >
                    botanyhelp/Remdata
                  </a>
                </span>
              </div>
            )}
          </div>

          {bootError ? (
            <div className="bg-white border border-red-200 rounded-lg p-6 max-w-xl">
              <h2 className="text-sm font-semibold text-red-800">
                Backend Initialization Error
              </h2>
              <p className="mt-1 text-xs text-slate-600">{bootError}</p>
              <button
                type="button"
                onClick={loadBootstrap}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : loadingBoot ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 flex items-center justify-center gap-3 text-sm text-slate-600">
              <span className="w-4 h-4 rounded-full border-2 border-blue-700 border-t-transparent animate-spin" />
              <span>Loading Remdat.json into FastAPI memory...</span>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <ControlPanel
                countries={countries}
                countryQuery={countryQuery}
                onCountryQueryChange={setCountryQuery}
                selectedCountry={selectedCountry}
                onSelectCountry={handleSelectCountry}
                scale={scale}
                onScaleChange={setScale}
                chartType={chartType}
                onChartTypeChange={setChartType}
                availableTypes={analytics?.available_types ?? []}
                disasterType={disasterType}
                onDisasterTypeChange={setDisasterType}
                showTrend={showTrend}
                onShowTrendChange={setShowTrend}
                health={health}
                reloading={reloading}
                onReload={handleReloadDataset}
              />

              <ChartStage
                chartUrl={chartUrl}
                country={selectedCountry}
                scale={scale}
                chartType={chartType}
                disasterType={disasterType}
                analytics={analytics}
                loadingAnalytics={loadingAnalytics}
              />
            </div>
          )}
        </section>

        {!loadingBoot && !bootError && (
          <>
            <hr className="border-slate-200" />
            <DataTables analytics={analytics} loading={loadingAnalytics} />
            <hr className="border-slate-200" />
            <CloudRunPanel selectedCountry={selectedCountry} />
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Remdat Atlas — FastAPI · Matplotlib · Seaborn · Pillow</span>
          <div className="flex items-center gap-4">
            <a href="/docs" target="_blank" rel="noreferrer" className="hover:text-slate-800">
              FastAPI OpenAPI Docs
            </a>
            <a
              href="https://github.com/botanyhelp/Remdata/raw/refs/heads/master/data/Remdat.json"
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-800"
            >
              Source Dataset (Remdat.json)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
