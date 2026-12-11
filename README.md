# Remdat Atlas — FastAPI + HTMX Disaster Mortality Visualizer

Pure Python **FastAPI** web application (with **Jinja2** templates and lightweight **HTMX** for dynamic updates — no React, Express, or Node.js runtime) that downloads `Remdat.json` from GitHub into memory on startup and renders annual fatality charts (`Killed` and `log10(Killed)`) per country using **Matplotlib**, **Seaborn**, and **Pillow**.

## Deploy to GCP Cloud Run (Single Container)

```bash
gcloud run deploy remdat-atlas \
  --source . \
  --region us-central1 \
  --memory 1Gi \
  --cpu 1 \
  --allow-unauthenticated
```

## Run Locally with Docker

```bash
docker build -t remdat-atlas .
docker run --rm -p 8080:8080 remdat-atlas
```

Open `http://localhost:8080` (FastAPI Swagger OpenAPI docs available at `http://localhost:8080/docs`).

## Run Locally with Python

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8080
```

## Routes

- `GET /` — Server-rendered HTML interface powered by FastAPI + Jinja2 + HTMX
- `GET /partials/dashboard` — HTMX HTML partial for dynamic chart & table updates
- `GET /api/chart?country=United%20States&scale=log10&chart_type=bar` — Server-rendered PNG via Matplotlib, Seaborn & Pillow
- `GET /api/countries` — Sorted list of all countries with summary counts
- `GET /api/country/{country}?disaster_type=All` — Annual fatalities, `log10(Killed)`, disaster breakdown, and major events
- `GET /api/country/{country}/csv` — Server-generated CSV export
- `GET /api/health` — Dataset memory status, record count, and source URL
- `POST /api/reload` — Re-downloads `Remdat.json` from GitHub into memory
