# Stage 1: Build the React frontend assets
FROM node:22-slim AS frontend-builder
WORKDIR /build

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

# Stage 2: Lightweight single-container Python FastAPI runtime for GCP Cloud Run
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLCONFIGDIR=/tmp/matplotlib \
    PORT=8080 \
    REMDAT_URL=https://github.com/botanyhelp/Remdata/raw/refs/heads/master/data/Remdat.json

WORKDIR /app

# Install system libraries required by Pillow & Matplotlib
RUN apt-get update && apt-get install -y --no-install-recommends \
    libfreetype6 \
    libpng16-16 \
    libjpeg62-turbo \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY --from=frontend-builder /build/dist ./dist

# Create non-root user for Cloud Run security best practices
RUN useradd --create-home --shell /bin/bash appuser \
    && mkdir -p /tmp/matplotlib \
    && chown -R appuser:appuser /app /tmp/matplotlib

USER appuser

EXPOSE 8080

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
