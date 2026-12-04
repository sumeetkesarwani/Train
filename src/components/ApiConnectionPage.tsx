import {
  CheckCircle2,
  Lock,
  RefreshCw,
  Server,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { testApiConnection } from '../services/apiClient';
import type { ApiConnectionStatus } from '../types/railway';

interface ApiConnectionPageProps {
  status: ApiConnectionStatus | null;
  onStatusUpdated: (next: ApiConnectionStatus) => void;
}

export function ApiConnectionPage({
  status,
  onStatusUpdated,
}: ApiConnectionPageProps) {
  const [testing, setTesting] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{
    ok: boolean;
    message: string;
    testedAt: string;
    latencyMs: number;
  } | null>(null);

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testApiConnection();
      onStatusUpdated(res.connectionStatus);
      setLastFeedback({
        ok: res.testResult.ok,
        message: res.testResult.message,
        testedAt: res.testResult.testedAt,
        latencyMs: res.testResult.latencyMs,
      });
    } catch (err: unknown) {
      setLastFeedback({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to execute connection test.',
        testedAt: new Date().toISOString(),
        latencyMs: 0,
      });
    } finally {
      setTesting(false);
    }
  };

  const isConnected = status?.connected ?? false;

  return (
    <div className="space-y-6">
      {/* Primary Connection Status Panel */}
      <section className="glass-panel rounded-xl p-6 sm:p-7">
        <div className="flex flex-col gap-4 border-b border-sky-400/12 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-sky-400">
              Provider-Independent Backend Adapter
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-slate-50">
              Railway API Connection
            </h2>
          </div>

          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${testing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{testing ? 'Testing Connection...' : 'Test Connection'}</span>
          </button>
        </div>

        {/* Status Grid */}
        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs text-slate-400">Connection Status</div>
            <div
              data-testid="api-status-label"
              className={`mt-1.5 inline-flex items-center gap-2 font-mono text-sm font-semibold ${
                isConnected ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isConnected ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{status?.statusLabel ?? 'NOT CONNECTED'}</span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Provider Name</div>
            <div className="mt-1.5 text-sm font-medium text-slate-100">
              {status?.providerName ?? 'Authorized Railway Provider (Not Configured)'}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Last Successful Test</div>
            <div className="mt-1.5 font-mono text-sm text-slate-200 tabular-nums">
              {status?.lastSuccessfulTest
                ? new Date(status.lastSuccessfulTest).toLocaleString()
                : 'Never'}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Request Usage & Rate Limit</div>
            <div className="mt-1.5 font-mono text-sm text-slate-100 tabular-nums">
              {status?.usage.totalRequests ?? 0} total · {status?.usage.cacheHits ?? 0} cached
            </div>
            <div className="font-mono text-xs text-slate-400 tabular-nums">
              Remaining: {status?.usage.rateLimitRemaining ?? 120} /{' '}
              {status?.usage.rateLimitMaxPerMinute ?? 120} per min
            </div>
          </div>
        </div>

        {/* Test Feedback Message */}
        <div
          role="status"
          className={`mt-5 flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
            lastFeedback?.ok
              ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-200'
              : 'border-rose-500/25 bg-rose-950/25 text-rose-200'
          }`}
        >
          {lastFeedback?.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          )}
          <div>
            <p className="font-medium">
              {lastFeedback?.message ??
                status?.lastTestMessage ??
                'Live railway availability is not connected. No real ticket availability has been verified.'}
            </p>
            {lastFeedback && (
              <p className="mt-1 font-mono text-xs opacity-80 tabular-nums">
                Tested at {new Date(lastFeedback.testedAt).toLocaleTimeString()} · Latency:{' '}
                {lastFeedback.latencyMs} ms
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Two-Column Details: Available Features & Secure Env Instructions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Available API Features */}
        <section className="glass-panel rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-100">
            Adapter Capabilities & Feature Readiness
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            All railway data endpoints are abstracted behind IRailwayProviderAdapter so providers can be swapped without modifying Logic 6.0.
          </p>

          <div className="mt-4 divide-y divide-sky-400/10">
            {(status?.availableFeatures ?? []).map((feat) => (
              <div
                key={feat.key}
                className="flex items-center justify-between gap-4 py-2.5 text-sm"
              >
                <span className="text-slate-200">{feat.label}</span>
                <span
                  className={`font-mono text-xs whitespace-nowrap ${
                    feat.activeLive ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {feat.activeLive ? 'LIVE ACTIVE' : 'ADAPTER READY · OFFLINE'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Backend Environment Configuration Instructions (No API key input or display!) */}
        <section className="glass-panel rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-100">
              Secure Backend Credential Configuration
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            All railway API credentials are <span className="font-semibold text-slate-100">optional during development</span> — the application runs without secrets in clearly labelled Demo Mode while Live API status remains <span className="font-mono text-rose-300">NOT CONNECTED</span>. When you are ready to connect an authorized provider, configure these variables exclusively on the server (never in browser forms, localStorage, or frontend JavaScript):
          </p>

          <div className="rounded-lg bg-[#050b1a] border border-sky-400/15 p-4 font-mono text-xs text-sky-200 space-y-1.5 overflow-x-auto">
            <div>RAILWAY_API_BASE_URL=https://api.authorized-provider.example/v1</div>
            <div>RAILWAY_API_KEY=&lt;configured-in-server-secrets-only&gt;</div>
            <div>RAILWAY_API_PROVIDER_NAME="Authorized Railway Provider"</div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-sky-400/10 pt-4 font-mono text-xs">
            <div>
              <div className="font-sans text-slate-400">RAILWAY_API_BASE_URL</div>
              <div
                className={`mt-1 font-semibold ${
                  status?.baseUrlConfigured ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {status?.baseUrlConfigured ? 'SET IN ENV' : 'NOT SET'}
              </div>
            </div>
            <div>
              <div className="font-sans text-slate-400">RAILWAY_API_KEY</div>
              <div
                className={`mt-1 font-semibold ${
                  status?.apiKeyConfigured ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {status?.apiKeyConfigured ? 'SET IN ENV (REDACTED)' : 'NOT SET'}
              </div>
            </div>
          </div>

          <div className="border-t border-sky-400/10 pt-3 text-xs text-slate-400 flex items-start gap-2">
            <Server className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
            <span>
              Compliance guarantee: This backend never scrapes IRCTC, never automates IRCTC login, and never executes automated ticket booking.
            </span>
          </div>
        </section>
      </div>

      {/* Recent API Errors */}
      <section className="glass-panel rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-100">
          Connection Diagnostics & Error Log
        </h3>
        {!status || status.errors.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No API errors recorded in this server session.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-sky-400/12 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Timestamp</th>
                  <th className="py-2 px-3 font-medium">Endpoint</th>
                  <th className="py-2 pl-3 font-medium">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/8 font-mono">
                {status.errors.map((err, i) => (
                  <tr key={i}>
                    <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap tabular-nums">
                      {new Date(err.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 text-sky-300 whitespace-nowrap">
                      {err.endpoint}
                    </td>
                    <td className="py-2.5 pl-3 font-sans text-rose-200">
                      {err.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
