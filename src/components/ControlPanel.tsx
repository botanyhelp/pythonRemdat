import { RefreshCw, Search } from 'lucide-react';
import type { ChartType, CountrySummary, HealthInfo, ScaleMode } from '../types';

interface ControlPanelProps {
  countries: CountrySummary[];
  countryQuery: string;
  onCountryQueryChange: (val: string) => void;
  selectedCountry: string;
  onSelectCountry: (country: string) => void;
  scale: ScaleMode;
  onScaleChange: (scale: ScaleMode) => void;
  chartType: ChartType;
  onChartTypeChange: (type: ChartType) => void;
  availableTypes: string[];
  disasterType: string;
  onDisasterTypeChange: (type: string) => void;
  showTrend: boolean;
  onShowTrendChange: (val: boolean) => void;
  health: HealthInfo | null;
  reloading: boolean;
  onReload: () => void;
}

const FEATURED_COUNTRIES = [
  'United States',
  'China P Rep',
  'India',
  'Bangladesh',
  'Japan',
  'Afghanistan',
];

export function ControlPanel({
  countries,
  countryQuery,
  onCountryQueryChange,
  selectedCountry,
  onSelectCountry,
  scale,
  onScaleChange,
  chartType,
  onChartTypeChange,
  availableTypes,
  disasterType,
  onDisasterTypeChange,
  showTrend,
  onShowTrendChange,
  health,
  reloading,
  onReload,
}: ControlPanelProps) {
  const query = countryQuery.trim().toLowerCase();
  const filteredCountries = query
    ? countries.filter((c) => c.name.toLowerCase().includes(query))
    : countries;

  // Always keep currently selected country reachable in the <select>
  const selectOptions =
    filteredCountries.some((c) => c.name === selectedCountry) || !selectedCountry
      ? filteredCountries
      : [
          ...countries.filter((c) => c.name === selectedCountry),
          ...filteredCountries,
        ];

  return (
    <aside
      aria-label="Chart parameters"
      className="w-full lg:w-[340px] shrink-0 bg-white border border-slate-200 rounded-lg p-5 flex flex-col gap-6 self-start"
    >
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Plot Parameters</h2>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          Configure country, scale transformation, and plot geometry rendered by FastAPI.
        </p>
      </div>

      {/* Country Selector */}
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="country-select" className="text-xs font-semibold text-slate-700">
            Country
          </label>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {filteredCountries.length} of {countries.length}
          </span>
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={countryQuery}
            onChange={(e) => onCountryQueryChange(e.target.value)}
            placeholder="Filter country list..."
            aria-label="Filter country list"
            className="w-full h-10 pl-8 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none transition-colors"
          />
        </div>

        <select
          id="country-select"
          value={selectedCountry}
          onChange={(e) => onSelectCountry(e.target.value)}
          className="w-full h-11 px-3 text-sm font-medium bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none transition-colors"
        >
          {selectOptions.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name} ({c.total_killed.toLocaleString()} killed)
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {FEATURED_COUNTRIES.filter((name) =>
            countries.some((c) => c.name === name),
          ).map((name) => {
            const active = selectedCountry === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  onCountryQueryChange('');
                  onSelectCountry(name);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-50 border-blue-200 text-blue-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-slate-200" />

      {/* Y-Axis Scale Mode */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700">Y-Axis Scale</span>
        <div
          role="group"
          aria-label="Y-Axis scale mode"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md border border-slate-200"
        >
          <button
            type="button"
            onClick={() => onScaleChange('log10')}
            aria-pressed={scale === 'log10'}
            className={`h-9 px-3 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              scale === 'log10'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            log₁₀(Killed)
          </button>
          <button
            type="button"
            onClick={() => onScaleChange('linear')}
            aria-pressed={scale === 'linear'}
            className={`h-9 px-3 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              scale === 'linear'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Linear Killed
          </button>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          {scale === 'log10'
            ? 'Base-10 logarithm compresses multi-order fatality spikes so moderate and extreme years remain readable together.'
            : 'Absolute annual fatality totals on an untransformed linear vertical axis.'}
        </p>
      </div>

      {/* Graphic Style */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-700">Plot Geometry</span>
        <div
          role="group"
          aria-label="Plot geometry"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md border border-slate-200"
        >
          {(
            [
              { id: 'bar', label: 'Bar' },
              { id: 'lollipop', label: 'Lollipop' },
              { id: 'line', label: 'Line' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChartTypeChange(opt.id)}
              aria-pressed={chartType === opt.id}
              className={`h-9 px-2.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartType === opt.id
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Disaster Type Filter */}
      <div className="space-y-2">
        <label htmlFor="disaster-type-select" className="block text-xs font-semibold text-slate-700">
          Hazard Category
        </label>
        <select
          id="disaster-type-select"
          value={disasterType}
          onChange={(e) => onDisasterTypeChange(e.target.value)}
          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none transition-colors"
        >
          <option value="All">All Disaster Types</option>
          {availableTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Rolling Mean Overlay */}
      <label className="flex items-center justify-between gap-3 py-1 cursor-pointer select-none">
        <div>
          <span className="block text-xs font-semibold text-slate-700">
            5-Year Rolling Mean
          </span>
          <span className="block text-xs text-slate-500">
            Dashed trend line over fatal years
          </span>
        </div>
        <input
          type="checkbox"
          checked={showTrend}
          onChange={(e) => onShowTrendChange(e.target.checked)}
          className="w-4 h-4 accent-blue-700 rounded cursor-pointer"
        />
      </label>

      <hr className="border-slate-200" />

      {/* Dataset Memory Cache Info */}
      <div className="space-y-3">
        <div className="text-xs text-slate-500 space-y-1">
          <div className="flex items-center justify-between">
            <span>In-Memory Records</span>
            <span className="font-mono tabular-nums text-slate-800 font-medium">
              {health ? health.total_records.toLocaleString() : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Temporal Coverage</span>
            <span className="font-mono tabular-nums text-slate-800 font-medium">
              {health?.year_range[0] && health?.year_range[1]
                ? `${health.year_range[0]}–${health.year_range[1]}`
                : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Rendering Stack</span>
            <span className="font-mono text-slate-800 font-medium">
              Matplotlib · Seaborn · PIL
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onReload}
          disabled={reloading}
          className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{reloading ? 'Reloading Remdat.json...' : 'Reload Dataset from GitHub'}</span>
        </button>
      </div>
    </aside>
  );
}
