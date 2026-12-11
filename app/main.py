from __future__ import annotations

import csv
import io
import math
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlencode

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.charts import render_country_chart
from app.data import store

APP_DIR = Path(__file__).resolve().parent
TEMPLATES_DIR = APP_DIR / "templates"
STATIC_DIR = APP_DIR / "static"

FEATURED_COUNTRIES = [
    "United States",
    "China P Rep",
    "India",
    "Bangladesh",
    "Japan",
    "Afghanistan",
]

templates = Jinja2Templates(directory=str(TEMPLATES_DIR))


def _fmt_int(value: Any) -> str:
    if value is None:
        return "—"
    try:
        return f"{int(value):,}"
    except (TypeError, ValueError):
        return str(value)


def _fmt_log10(value: Any) -> str:
    if value is None:
        return "—"
    try:
        return f"{float(value):.3f}"
    except (TypeError, ValueError):
        return "—"


templates.env.filters["fmt_int"] = _fmt_int
templates.env.filters["fmt_log10"] = _fmt_log10


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await store.load()
    yield


app = FastAPI(
    title="Remdat Atlas",
    description=(
        "FastAPI + HTMX web application that loads Remdat.json into memory and renders "
        "annual disaster mortality charts (linear and log10) using Matplotlib, Seaborn, and Pillow."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def _resolve_country(requested: str | None) -> str:
    if requested and requested in store.records_by_country:
        return requested
    if "United States" in store.records_by_country:
        return "United States"
    if store.countries_summary:
        return store.countries_summary[0]["name"]
    return ""


def _parse_trend_param(request: Request, default: bool = True) -> bool:
    vals = request.query_params.getlist("show_trend")
    if not vals:
        return default
    return any(v.lower() in {"true", "1", "on", "yes"} for v in vals)


def _sort_series(series: list[dict[str, Any]], sort: str) -> list[dict[str, Any]]:
    if sort == "year_asc":
        return sorted(series, key=lambda r: r["year"])
    if sort == "killed_desc":
        return sorted(series, key=lambda r: (-r["killed"], -r["year"]))
    return sorted(series, key=lambda r: -r["year"])


def _build_view_context(
    request: Request,
    country: str | None = None,
    scale: str = "log10",
    chart_type: str = "bar",
    disaster_type: str = "All",
    show_trend: bool = True,
    sort: str = "year_desc",
    cache_bust: int = 0,
    reset_hazard: bool = False,
) -> dict[str, Any]:
    resolved_country = _resolve_country(country)
    safe_scale: Literal["log10", "linear"] = "linear" if scale == "linear" else "log10"
    safe_chart_type: Literal["bar", "lollipop", "line"] = (
        chart_type if chart_type in {"bar", "lollipop", "line"} else "bar"
    )
    safe_sort = sort if sort in {"year_desc", "year_asc", "killed_desc"} else "year_desc"

    # Load full analytics first to inspect valid hazard categories for this country
    raw_analytics = store.get_country_analytics(resolved_country, disaster_type="All")
    available_types = raw_analytics["available_types"] if raw_analytics else []

    if reset_hazard or (disaster_type != "All" and disaster_type not in available_types):
        safe_disaster_type = "All"
    else:
        safe_disaster_type = disaster_type

    analytics = (
        store.get_country_analytics(resolved_country, disaster_type=safe_disaster_type)
        if resolved_country
        else None
    )

    sorted_series = _sort_series(analytics["yearly_series"], safe_sort) if analytics else []

    total_killed = analytics["summary"]["total_killed"] if analytics else 0
    total_log10 = f"{math.log10(total_killed):.2f}" if total_killed > 0 else None

    chart_params: dict[str, Any] = {
        "country": resolved_country,
        "scale": safe_scale,
        "chart_type": safe_chart_type,
        "disaster_type": safe_disaster_type,
        "show_trend": "true" if show_trend else "false",
        "dpi": 150,
    }
    if cache_bust:
        chart_params["v"] = cache_bust

    chart_url = f"/api/chart?{urlencode(chart_params)}"
    download_params = {**chart_params, "dpi": 300, "download": "true"}
    download_params.pop("v", None)
    download_url = f"/api/chart?{urlencode(download_params)}"
    fullsize_params = {**chart_params, "dpi": 300}
    fullsize_params.pop("v", None)
    fullsize_url = f"/api/chart?{urlencode(fullsize_params)}"

    csv_url = (
        f"/api/country/{resolved_country}/csv?"
        f"{urlencode({'disaster_type': safe_disaster_type, 'sort': safe_sort})}"
    )

    page_query = urlencode(
        {
            "country": resolved_country,
            "scale": safe_scale,
            "chart_type": safe_chart_type,
            "disaster_type": safe_disaster_type,
            "show_trend": "true" if show_trend else "false",
            "sort": safe_sort,
        }
    )

    featured = [c for c in FEATURED_COUNTRIES if c in store.records_by_country]

    return {
        "request": request,
        "health": store.health(),
        "countries": store.list_countries(),
        "featured_countries": featured,
        "selected_country": resolved_country,
        "scale": safe_scale,
        "chart_type": safe_chart_type,
        "disaster_type": safe_disaster_type,
        "available_types": available_types,
        "show_trend": show_trend,
        "sort": safe_sort,
        "analytics": analytics,
        "sorted_series": sorted_series,
        "total_log10": total_log10,
        "chart_url": chart_url,
        "download_url": download_url,
        "fullsize_url": fullsize_url,
        "csv_url": csv_url,
        "page_url": f"/?{page_query}",
    }


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
async def index_page(
    request: Request,
    country: str | None = Query(default=None),
    scale: str = Query(default="log10"),
    chart_type: str = Query(default="bar"),
    disaster_type: str = Query(default="All"),
    sort: str = Query(default="year_desc"),
):
    show_trend = _parse_trend_param(request, default=True)
    ctx = _build_view_context(
        request=request,
        country=country,
        scale=scale,
        chart_type=chart_type,
        disaster_type=disaster_type,
        show_trend=show_trend,
        sort=sort,
    )
    return templates.TemplateResponse(request, "index.html", ctx)


@app.get("/partials/dashboard", response_class=HTMLResponse, include_in_schema=False)
async def partial_dashboard(
    request: Request,
    country: str | None = Query(default=None),
    scale: str = Query(default="log10"),
    chart_type: str = Query(default="bar"),
    disaster_type: str = Query(default="All"),
    sort: str = Query(default="year_desc"),
    reset_hazard: bool = Query(default=False),
    sync_country: bool = Query(default=False),
):
    show_trend = _parse_trend_param(request, default=True)
    ctx = _build_view_context(
        request=request,
        country=country,
        scale=scale,
        chart_type=chart_type,
        disaster_type=disaster_type,
        show_trend=show_trend,
        sort=sort,
        reset_hazard=reset_hazard,
    )
    ctx["oob"] = True
    ctx["sync_country"] = sync_country
    response = templates.TemplateResponse(request, "partials/dashboard.html", ctx)
    response.headers["HX-Replace-Url"] = ctx["page_url"]
    return response


@app.get("/partials/country-options", response_class=HTMLResponse, include_in_schema=False)
async def partial_country_options(
    request: Request,
    q: str = Query(default=""),
    country: str | None = Query(default=None),
):
    selected = _resolve_country(country)
    needle = q.strip().lower()
    all_countries = store.list_countries()
    filtered = (
        [c for c in all_countries if needle in c["name"].lower()] if needle else all_countries
    )
    if selected and not any(c["name"] == selected for c in filtered):
        selected_rows = [c for c in all_countries if c["name"] == selected]
        options = selected_rows + filtered
    else:
        options = filtered

    return templates.TemplateResponse(
        request,
        "partials/country_options.html",
        {
            "request": request,
            "options": options,
            "filtered_count": len(filtered),
            "total_count": len(all_countries),
            "selected_country": selected,
            "oob": True,
        },
    )


@app.post("/partials/reload", response_class=HTMLResponse, include_in_schema=False)
async def partial_reload(request: Request):
    form = await request.form()
    await store.load()

    country = str(form.get("country") or "") or None
    scale = str(form.get("scale") or "log10")
    chart_type = str(form.get("chart_type") or "bar")
    disaster_type = str(form.get("disaster_type") or "All")
    sort = str(form.get("sort") or "year_desc")
    trend_vals = form.getlist("show_trend")
    show_trend = any(str(v).lower() in {"true", "1", "on", "yes"} for v in trend_vals) if trend_vals else True

    ctx = _build_view_context(
        request=request,
        country=country,
        scale=scale,
        chart_type=chart_type,
        disaster_type=disaster_type,
        show_trend=show_trend,
        sort=sort,
        cache_bust=int(store.total_records),
    )
    ctx["oob"] = True
    ctx["sync_country"] = False
    ctx["sync_provenance"] = True
    return templates.TemplateResponse(request, "partials/dashboard.html", ctx)


# ---------------------------------------------------------------------------
# JSON, CSV & PNG API Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/health")
async def get_health():
    return store.health()


@app.post("/api/reload")
async def reload_dataset():
    try:
        info = await store.load()
        return {"reloaded": True, **info}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to reload Remdat.json: {exc}") from exc


@app.get("/api/countries")
async def get_countries():
    return {
        "count": len(store.countries_summary),
        "countries": store.list_countries(),
    }


@app.get("/api/country/{country_name:path}/csv")
async def get_country_csv(
    country_name: str,
    disaster_type: str = Query(default="All"),
    sort: str = Query(default="year_desc"),
):
    analytics = store.get_country_analytics(country_name, disaster_type=disaster_type)
    if analytics is None:
        raise HTTPException(status_code=404, detail=f"Country '{country_name}' not found.")

    rows = _sort_series(analytics["yearly_series"], sort)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Country", "Year", "Events", "Killed", "Log10_Killed", "Dominant_Type"])
    for row in rows:
        writer.writerow(
            [
                analytics["country"],
                row["year"],
                row["event_count"],
                row["killed"],
                f"{row['log10_killed']:.4f}" if row["log10_killed"] is not None else "",
                row["dominant_type"],
            ]
        )

    safe_slug = "".join(ch if ch.isalnum() else "_" for ch in country_name.lower()).strip("_")
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="remdat_{safe_slug}_annual_fatalities.csv"'
        },
    )


@app.get("/api/country/{country_name:path}")
async def get_country_data(
    country_name: str,
    disaster_type: str = Query(default="All", description="Optional disaster type filter"),
):
    analytics = store.get_country_analytics(country_name, disaster_type=disaster_type)
    if analytics is None:
        raise HTTPException(status_code=404, detail=f"Country '{country_name}' not found.")
    return analytics


@app.get("/api/chart")
async def get_country_chart(
    country: str = Query(..., description="Country name from Remdat.json"),
    scale: Literal["log10", "linear"] = Query(
        default="log10", description="Y-axis scale: log10(Killed) or linear Killed"
    ),
    chart_type: Literal["bar", "lollipop", "line"] = Query(
        default="bar", description="Plot geometry"
    ),
    disaster_type: str = Query(default="All", description="Optional disaster type filter"),
    show_trend: bool = Query(default=True, description="Overlay 5-year rolling mean"),
    dpi: int = Query(default=150, ge=96, le=300, description="Output PNG DPI"),
    download: bool = Query(default=False, description="Force file download header"),
):
    analytics = store.get_country_analytics(country, disaster_type=disaster_type)
    if analytics is None:
        raise HTTPException(status_code=404, detail=f"Country '{country}' not found.")

    png_bytes = render_country_chart(
        analytics=analytics,
        scale=scale,
        chart_type=chart_type,
        show_trend=show_trend,
        dpi=dpi,
    )

    safe_slug = "".join(ch if ch.isalnum() else "_" for ch in country.lower()).strip("_")
    headers = {
        "Cache-Control": "public, max-age=60",
        "X-Chart-Engine": "matplotlib-seaborn-pillow",
    }
    if download:
        filename = f"remdat_{safe_slug}_{scale}_{chart_type}.png"
        headers["Content-Disposition"] = f'attachment; filename="{filename}"'

    return Response(content=png_bytes, media_type="image/png", headers=headers)
