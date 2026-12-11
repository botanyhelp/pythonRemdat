from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.charts import render_country_chart
from app.data import store

DIST_DIR = Path(__file__).resolve().parent.parent / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await store.load()
    yield


app = FastAPI(
    title="Remdat Atlas API",
    description=(
        "FastAPI service that loads Remdat.json into memory and renders "
        "annual disaster mortality charts (linear and log10) using Matplotlib, Seaborn, and Pillow."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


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


# Single-container Cloud Run static frontend serving when dist/ is built
if DIST_DIR.exists() and (DIST_DIR / "index.html").exists():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/", include_in_schema=False)
    async def serve_root():
        return FileResponse(DIST_DIR / "index.html")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        candidate = (DIST_DIR / full_path).resolve()
        if candidate.is_file() and str(candidate).startswith(str(DIST_DIR.resolve())):
            return FileResponse(candidate)
        return FileResponse(DIST_DIR / "index.html")
else:

    @app.get("/", include_in_schema=False)
    async def api_root():
        return JSONResponse(
            {
                "service": "Remdat Atlas FastAPI",
                "docs": "/docs",
                "health": "/api/health",
                "countries": "/api/countries",
                "chart_example": "/api/chart?country=United%20States&scale=log10",
            }
        )
