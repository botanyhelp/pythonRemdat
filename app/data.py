from __future__ import annotations

import json
import math
import os
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

DEFAULT_REMDAT_URL = (
    "https://github.com/botanyhelp/Remdata/raw/refs/heads/master/data/Remdat.json"
)

LOCAL_FALLBACK_PATH = (
    Path(__file__).resolve().parent.parent
    / "public"
    / "assets"
    / "aistudio"
    / "Paste_December_11__2026_-_10_53AM_0b84a540"
)


def _extract_year(raw_start: Any) -> int | None:
    if raw_start is None:
        return None
    text = str(raw_start).strip()
    if len(text) >= 4 and text[:4].isdigit():
        year = int(text[:4])
        if 1800 <= year <= 2100:
            return year
    return None


def _format_date(raw_date: Any) -> str:
    if raw_date is None:
        return "—"
    text = str(raw_date).strip()
    if len(text) == 8 and text.isdigit():
        return f"{text[:4]}-{text[4:6]}-{text[6:8]}"
    return text or "—"


def _parse_killed(raw_killed: Any) -> int:
    if raw_killed is None or raw_killed == "":
        return 0
    try:
        val = int(float(raw_killed))
        return max(0, val)
    except (ValueError, TypeError):
        return 0


class RemdatStore:
    """In-memory index over Remdat.json loaded from GitHub at startup."""

    def __init__(self) -> None:
        self.source_url: str = os.environ.get("REMDAT_URL", DEFAULT_REMDAT_URL)
        self.source_origin: str = "unloaded"
        self.loaded_at: str | None = None
        self.total_records: int = 0
        self.min_year: int | None = None
        self.max_year: int | None = None
        self.records_by_country: dict[str, list[dict[str, Any]]] = {}
        self.countries_summary: list[dict[str, Any]] = []

    async def load(self) -> dict[str, Any]:
        """Download Remdat.json into memory; fall back to local bundled copy if offline."""
        raw_records: list[dict[str, Any]] | None = None
        origin = self.source_url

        try:
            async with httpx.AsyncClient(
                follow_redirects=True,
                timeout=httpx.Timeout(30.0, connect=10.0),
                headers={"User-Agent": "RemdatAtlas-FastAPI/1.0"},
            ) as client:
                response = await client.get(self.source_url)
                response.raise_for_status()
                parsed = response.json()
                if isinstance(parsed, list) and len(parsed) > 0:
                    raw_records = parsed
        except Exception:
            raw_records = None

        if raw_records is None:
            if LOCAL_FALLBACK_PATH.exists():
                with LOCAL_FALLBACK_PATH.open("r", encoding="utf-8") as fh:
                    raw_records = json.load(fh)
                origin = "local-fallback"
            else:
                raise RuntimeError(
                    f"Unable to download dataset from {self.source_url} and no local fallback exists."
                )

        self._index_records(raw_records, origin)
        return self.health()

    def _index_records(self, raw_records: list[dict[str, Any]], origin: str) -> None:
        by_country: dict[str, list[dict[str, Any]]] = defaultdict(list)
        all_years: list[int] = []

        for item in raw_records:
            country = str(item.get("Country") or "").strip()
            if not country:
                continue
            year = _extract_year(item.get("Start"))
            if year is None:
                year = _extract_year(item.get("End"))
            if year is None:
                continue

            killed = _parse_killed(item.get("Killed"))
            disaster_type = str(item.get("Type") or "Unspecified").strip() or "Unspecified"
            sub_type = str(item.get("Sub_Type") or "").strip()
            location = str(item.get("Location") or "").strip()
            name = str(item.get("Name") or "").strip()

            normalized = {
                "id": str(item.get("Id") or ""),
                "year": year,
                "start_date": _format_date(item.get("Start")),
                "end_date": _format_date(item.get("End")),
                "country": country,
                "location": location,
                "type": disaster_type,
                "sub_type": sub_type,
                "name": name,
                "killed": killed,
            }
            by_country[country].append(normalized)
            all_years.append(year)

        summaries: list[dict[str, Any]] = []
        for country in sorted(by_country.keys()):
            rows = by_country[country]
            years = [r["year"] for r in rows]
            total_killed = sum(r["killed"] for r in rows)
            fatal_events = sum(1 for r in rows if r["killed"] > 0)
            summaries.append(
                {
                    "name": country,
                    "total_events": len(rows),
                    "fatal_events": fatal_events,
                    "total_killed": total_killed,
                    "min_year": min(years),
                    "max_year": max(years),
                }
            )

        self.records_by_country = dict(by_country)
        self.countries_summary = summaries
        self.total_records = sum(len(v) for v in by_country.values())
        self.min_year = min(all_years) if all_years else None
        self.max_year = max(all_years) if all_years else None
        self.source_origin = origin
        self.loaded_at = datetime.now(timezone.utc).isoformat()

    def health(self) -> dict[str, Any]:
        return {
            "status": "ready" if self.total_records > 0 else "loading",
            "source_url": self.source_url,
            "source_origin": self.source_origin,
            "loaded_at": self.loaded_at,
            "total_records": self.total_records,
            "country_count": len(self.countries_summary),
            "year_range": [self.min_year, self.max_year],
        }

    def list_countries(self) -> list[dict[str, Any]]:
        return self.countries_summary

    def get_country_analytics(
        self, country: str, disaster_type: str | None = None
    ) -> dict[str, Any] | None:
        all_rows = self.records_by_country.get(country)
        if all_rows is None:
            return None

        type_counts = Counter(r["type"] for r in all_rows)
        available_types = [t for t, _ in type_counts.most_common()]

        active_filter = (disaster_type or "").strip()
        if active_filter and active_filter.lower() != "all":
            rows = [r for r in all_rows if r["type"] == active_filter]
        else:
            active_filter = "All"
            rows = all_rows

        yearly_killed: dict[int, int] = defaultdict(int)
        yearly_events: dict[int, int] = defaultdict(int)
        yearly_types: dict[int, Counter[str]] = defaultdict(Counter)

        for r in rows:
            yr = r["year"]
            yearly_killed[yr] += r["killed"]
            yearly_events[yr] += 1
            yearly_types[yr][r["type"]] += max(1, r["killed"])

        years_sorted = sorted(yearly_events.keys())
        series: list[dict[str, Any]] = []
        for yr in years_sorted:
            k = yearly_killed[yr]
            log_k = round(math.log10(k), 4) if k > 0 else None
            dominant = yearly_types[yr].most_common(1)[0][0] if yearly_types[yr] else "Unspecified"
            series.append(
                {
                    "year": yr,
                    "killed": k,
                    "log10_killed": log_k,
                    "event_count": yearly_events[yr],
                    "dominant_type": dominant,
                }
            )

        total_killed = sum(r["killed"] for r in rows)
        fatal_years = [s for s in series if s["killed"] > 0]
        peak = max(fatal_years, key=lambda s: s["killed"]) if fatal_years else None

        type_breakdown_killed: dict[str, int] = defaultdict(int)
        type_breakdown_events: dict[str, int] = defaultdict(int)
        for r in rows:
            type_breakdown_killed[r["type"]] += r["killed"]
            type_breakdown_events[r["type"]] += 1

        disaster_breakdown = sorted(
            [
                {
                    "type": t,
                    "killed": type_breakdown_killed[t],
                    "events": type_breakdown_events[t],
                }
                for t in type_breakdown_events
            ],
            key=lambda x: (-x["killed"], -x["events"]),
        )

        top_events = sorted(
            rows, key=lambda r: (r["killed"], r["year"]), reverse=True
        )[:25]

        return {
            "country": country,
            "disaster_type_filter": active_filter,
            "available_types": available_types,
            "summary": {
                "total_events": len(rows),
                "fatal_events": sum(1 for r in rows if r["killed"] > 0),
                "total_killed": total_killed,
                "years_with_events": len(years_sorted),
                "years_with_fatalities": len(fatal_years),
                "min_year": min(years_sorted) if years_sorted else None,
                "max_year": max(years_sorted) if years_sorted else None,
                "peak_year": peak["year"] if peak else None,
                "peak_killed": peak["killed"] if peak else 0,
                "peak_log10": peak["log10_killed"] if peak else None,
                "median_annual_killed": (
                    sorted(s["killed"] for s in fatal_years)[len(fatal_years) // 2]
                    if fatal_years
                    else 0
                ),
            },
            "yearly_series": series,
            "disaster_breakdown": disaster_breakdown,
            "top_events": top_events,
        }


store = RemdatStore()
