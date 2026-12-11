import { useState } from 'react';
import { ArrowUpDown, Download } from 'lucide-react';
import type { CountryAnalytics } from '../types';

interface DataTablesProps {
  analytics: CountryAnalytics | null;
  loading: boolean;
}

type SortKey = 'year_desc' | 'year_asc' | 'killed_desc';

export function DataTables({ analytics, loading }: DataTablesProps) {
  const [sortBy, setSortBy] = useState<SortKey>('year_desc');

  const series = analytics?.yearly_series ?? [];
  const sortedSeries = [...series].sort((a, b) => {
    if (sortBy === 'year_desc') return b.year - a.year;
    if (sortBy === 'year_asc') return a.year - b.year;
    return b.killed - a.killed || b.year - a.year;
  });

  const handleExportCsv = () => {
    if (!analytics) return;
    const header = ['Country', 'Year', 'Events', 'Killed', 'Log10_Killed', 'Dominant_Type'];
    const lines = [
      header.join(','),
      ...sortedSeries.map((row) =>
        [
          `"${analytics.country.replace(/"/g, '""')}"`,
          row.year,
          row.event_count,
          row.killed,
          row.log10_killed !== null ? row.log10_killed.toFixed(4) : '',
          `"${row.dominant_type.replace(/"/g, '""')}"`,
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = analytics.country.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    link.download = `remdat_${slug}_annual_fatalities.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10">
      {/* Annual Aggregated Table */}
      <section id="annual-data" className="scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Annual Fatality Series
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Year-by-year totals and base-10 logarithms for{' '}
              <span className="font-medium text-slate-800">{analytics?.country ?? '—'}</span>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <label htmlFor="annual-sort" className="sr-only">
                Sort annual table
              </label>
              <select
                id="annual-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="h-9 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="year_desc">Newest Year First</option>
                <option value="year_asc">Oldest Year First</option>
                <option value="killed_desc">Highest Killed First</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!analytics || sortedSeries.length === 0}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Year</th>
                  <th className="py-3 px-4 text-right">Events</th>
                  <th className="py-3 px-4 text-right">Killed</th>
                  <th className="py-3 px-4 text-right">log₁₀(Killed)</th>
                  <th className="py-3 px-4">Primary Hazard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                      Loading annual statistics...
                    </td>
                  </tr>
                ) : sortedSeries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                      No matching annual records for the selected filter.
                    </td>
                  </tr>
                ) : (
                  sortedSeries.map((row) => (
                    <tr key={row.year} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-900">
                        {row.year}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">
                        {row.event_count.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right font-medium text-slate-900">
                        {row.killed.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">
                        {row.log10_killed !== null ? row.log10_killed.toFixed(3) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{row.dominant_type}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Major Individual Events + Hazard Share */}
      <section id="major-events" className="scroll-mt-20">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Deadliest Recorded Events
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Top individual historical records ranked by reported fatalities in{' '}
            <span className="font-medium text-slate-800">{analytics?.country ?? '—'}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Events Table */}
          <div className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Start Date</th>
                    <th className="py-3 px-4">Hazard Type</th>
                    <th className="py-3 px-4">Location / Name</th>
                    <th className="py-3 px-4 text-right">Killed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                        Loading event records...
                      </td>
                    </tr>
                  ) : !analytics || analytics.top_events.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                        No events available.
                      </td>
                    </tr>
                  ) : (
                    analytics.top_events.map((ev, idx) => (
                      <tr
                        key={`${ev.id}-${idx}`}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                          {ev.start_date}
                        </td>
                        <td className="py-2.5 px-4 text-slate-900 font-medium">
                          <div>{ev.type}</div>
                          {ev.sub_type && ev.sub_type !== ev.type && (
                            <div className="text-xs text-slate-500">{ev.sub_type}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 text-xs max-w-[260px]">
                          <div className="truncate" title={ev.location || ev.name || '—'}>
                            {ev.location || ev.name || '—'}
                          </div>
                          {ev.name && ev.location && (
                            <div className="text-slate-400 truncate" title={ev.name}>
                              {ev.name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                          {ev.killed.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Hazard Breakdown */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Fatalities by Hazard</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Distribution across disaster categories
            </p>

            <div className="mt-4 space-y-3.5">
              {!analytics || analytics.disaster_breakdown.length === 0 ? (
                <p className="text-xs text-slate-500">No breakdown available.</p>
              ) : (
                analytics.disaster_breakdown.slice(0, 8).map((item) => {
                  const total = analytics.summary.total_killed || 1;
                  const pct =
                    analytics.summary.total_killed > 0
                      ? (item.killed / total) * 100
                      : 0;
                  return (
                    <div key={item.type} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 truncate">
                          {item.type}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {item.killed.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded-full"
                          style={{ width: `${Math.max(pct, item.killed > 0 ? 2 : 0)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                        <span>{item.events} events</span>
                        <span>{pct.toFixed(1)}%</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
