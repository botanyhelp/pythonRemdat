import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

interface CloudRunPanelProps {
  selectedCountry: string;
}

const GCLOUD_COMMAND = `gcloud run deploy remdat-atlas \\
  --source . \\
  --region us-central1 \\
  --memory 1Gi \\
  --cpu 1 \\
  --allow-unauthenticated`;

const DOCKER_COMMAND = `docker build -t remdat-atlas .
docker run --rm -p 8080:8080 remdat-atlas`;

export function CloudRunPanel({ selectedCountry }: CloudRunPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe contexts
    }
  };

  const encodedCountry = encodeURIComponent(selectedCountry || 'United States');

  return (
    <section id="cloud-run" className="scroll-mt-20 pt-2">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900">
          FastAPI Endpoints &amp; GCP Cloud Run Deployment
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Packaged in a single multi-stage Docker container running Uvicorn + FastAPI on port 8080.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live FastAPI Endpoints */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-900">Live FastAPI Routes</h3>
            <a
              href="/docs"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4 whitespace-nowrap"
            >
              <span>Open Swagger UI</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-blue-700 mr-2">GET</span>
                <a
                  href={`/api/chart?country=${encodedCountry}&scale=log10&chart_type=bar`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-slate-800 hover:text-blue-700 underline-offset-2 hover:underline break-all"
                >
                  /api/chart?country={encodedCountry}&amp;scale=log10
                </a>
              </div>
              <span className="text-slate-500 shrink-0">PNG Graphic</span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-blue-700 mr-2">GET</span>
                <a
                  href="/api/countries"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-slate-800 hover:text-blue-700 underline-offset-2 hover:underline"
                >
                  /api/countries
                </a>
              </div>
              <span className="text-slate-500 shrink-0">227 Countries</span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-blue-700 mr-2">GET</span>
                <a
                  href={`/api/country/${encodedCountry}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-slate-800 hover:text-blue-700 underline-offset-2 hover:underline break-all"
                >
                  /api/country/{encodedCountry}
                </a>
              </div>
              <span className="text-slate-500 shrink-0">Annual JSON</span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-blue-700 mr-2">GET</span>
                <a
                  href="/api/health"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-slate-800 hover:text-blue-700 underline-offset-2 hover:underline"
                >
                  /api/health
                </a>
              </div>
              <span className="text-slate-500 shrink-0">Memory Status</span>
            </div>
          </div>
        </div>

        {/* Cloud Run Single-Container Commands */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Single-Container Cloud Run Commands
          </h3>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Deploy directly from source to Cloud Run
                </span>
                <button
                  type="button"
                  onClick={() => copyText('gcloud', GCLOUD_COMMAND)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {copiedId === 'gcloud' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto leading-relaxed">
                <code>{GCLOUD_COMMAND}</code>
              </pre>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Build and test single container locally
                </span>
                <button
                  type="button"
                  onClick={() => copyText('docker', DOCKER_COMMAND)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {copiedId === 'docker' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto leading-relaxed">
                <code>{DOCKER_COMMAND}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
