export type ScaleMode = 'log10' | 'linear';
export type ChartType = 'bar' | 'lollipop' | 'line';

export interface HealthInfo {
  status: string;
  source_url: string;
  source_origin: string;
  loaded_at: string | null;
  total_records: number;
  country_count: number;
  year_range: [number | null, number | null];
}

export interface CountrySummary {
  name: string;
  total_events: number;
  fatal_events: number;
  total_killed: number;
  min_year: number;
  max_year: number;
}

export interface YearlyPoint {
  year: number;
  killed: number;
  log10_killed: number | null;
  event_count: number;
  dominant_type: string;
}

export interface DisasterBreakdownItem {
  type: string;
  killed: number;
  events: number;
}

export interface DisasterEvent {
  id: string;
  year: number;
  start_date: string;
  end_date: string;
  country: string;
  location: string;
  type: string;
  sub_type: string;
  name: string;
  killed: number;
}

export interface CountryAnalytics {
  country: string;
  disaster_type_filter: string;
  available_types: string[];
  summary: {
    total_events: number;
    fatal_events: number;
    total_killed: number;
    years_with_events: number;
    years_with_fatalities: number;
    min_year: number | null;
    max_year: number | null;
    peak_year: number | null;
    peak_killed: number;
    peak_log10: number | null;
    median_annual_killed: number;
  };
  yearly_series: YearlyPoint[];
  disaster_breakdown: DisasterBreakdownItem[];
  top_events: DisasterEvent[];
}
