import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FASTAPI_PORT = Number(process.env.FASTAPI_PORT || 8001);
const FASTAPI_ORIGIN = `http://127.0.0.1:${FASTAPI_PORT}`;

let pythonProc: ChildProcess | null = null;
let fastapiReadyPromise: Promise<void> | null = null;

function resolvePythonBinary(): string {
  const venvPython = path.join(__dirname, '.venv', 'bin', 'python');
  if (fs.existsSync(venvPython)) {
    return venvPython;
  }
  return 'python3';
}

async function waitForFastApi(timeoutMs = 30000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${FASTAPI_ORIGIN}/api/health`);
      if (res.ok) {
        return;
      }
    } catch {
      // FastAPI is still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for FastAPI backend to start.');
}

function startFastApiBackend(): Promise<void> {
  if (fastapiReadyPromise) {
    return fastapiReadyPromise;
  }

  const pyBin = resolvePythonBinary();
  pythonProc = spawn(
    pyBin,
    [
      '-m',
      'uvicorn',
      'app.main:app',
      '--host',
      '127.0.0.1',
      '--port',
      String(FASTAPI_PORT),
      '--workers',
      '1',
    ],
    {
      cwd: __dirname,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
        MPLCONFIGDIR: '/tmp/matplotlib',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  pythonProc.stdout?.on('data', (chunk) => {
    process.stdout.write(`[fastapi] ${chunk}`);
  });
  pythonProc.stderr?.on('data', (chunk) => {
    process.stderr.write(`[fastapi] ${chunk}`);
  });
  pythonProc.on('exit', (code, signal) => {
    console.log(`[fastapi] exited (code=${code}, signal=${signal})`);
    pythonProc = null;
    fastapiReadyPromise = null;
  });

  fastapiReadyPromise = waitForFastApi();
  return fastapiReadyPromise;
}

function cleanupPython() {
  if (pythonProc && !pythonProc.killed) {
    pythonProc.kill('SIGTERM');
    pythonProc = null;
  }
}

process.on('SIGINT', () => {
  cleanupPython();
  process.exit(0);
});
process.on('SIGTERM', () => {
  cleanupPython();
  process.exit(0);
});
process.on('exit', cleanupPython);

async function proxyToFastApi(req: express.Request, res: express.Response) {
  try {
    await startFastApiBackend();
    const targetUrl = `${FASTAPI_ORIGIN}${req.originalUrl}`;
    const init: RequestInit = {
      method: req.method,
      headers: {
        accept: req.headers.accept || '*/*',
      },
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const contentType = req.headers['content-type'];
      if (contentType) {
        (init.headers as Record<string, string>)['content-type'] = contentType;
      }
      if (req.body && Object.keys(req.body).length > 0) {
        init.body = JSON.stringify(req.body);
      }
    }

    const upstream = await fetch(targetUrl, init);
    res.status(upstream.status);

    const passthroughHeaders = [
      'content-type',
      'content-disposition',
      'cache-control',
      'x-chart-engine',
    ];
    for (const h of passthroughHeaders) {
      const val = upstream.headers.get(h);
      if (val) {
        res.setHeader(h, val);
      }
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.send(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'FastAPI backend unavailable';
    res.status(502).json({ detail: message });
  }
}

async function createServer() {
  const app = express();
  app.use(express.json());

  // Boot FastAPI immediately on startup so Remdat.json loads into memory right away
  startFastApiBackend().catch((err) => {
    console.error('[fastapi] startup error:', err);
  });

  // Proxy FastAPI endpoints and Swagger OpenAPI routes
  app.use('/api', proxyToFastApi);
  app.get('/docs', proxyToFastApi);
  app.get('/redoc', proxyToFastApi);
  app.get('/openapi.json', proxyToFastApi);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (FastAPI on :${FASTAPI_PORT})`);
  });
}

createServer();
