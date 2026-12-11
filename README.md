# Remdat Atlas — FastAPI Disaster Mortality Visualizer

Single-container Python **FastAPI** application that downloads `Remdat.json` from GitHub into memory on startup and generates annual fatality graphics (`Killed` and `log10(Killed)`) per country using **Matplotlib**, **Seaborn**, and **Pillow**.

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

Open `http://localhost:8080` (FastAPI OpenAPI docs available at `http://localhost:8080/docs`).

## API Endpoints

- `GET /api/health` — Dataset status, record count, and source URL
- `GET /api/countries` — Sorted list of all countries with summary counts
- `GET /api/country/{country}?disaster_type=All` — Annual fatalities, `log10(Killed)`, disaster breakdown, and major events
- `GET /api/chart?country=United%20States&scale=log10&chart_type=bar&show_trend=true&dpi=150` — Server-rendered PNG via Matplotlib, Seaborn & Pillow
- `POST /api/reload` — Re-downloads `Remdat.json` from GitHub into memory
