import {
  ArrowRight,
  Clock,
  FlaskConical,
  Plug,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  ApiConnectionStatus,
  DemoTrainPreset,
  SearchHistoryEntry,
} from '../types/railway';

interface DashboardHomeProps {
  connectionStatus: ApiConnectionStatus | null;
  history: SearchHistoryEntry[];
  demoPresets: DemoTrainPreset[];
  onStartSearch: (mode: 'live' | 'demo') => void;
  onLaunchDemoPreset: (preset: DemoTrainPreset) => void;
  onOpenApiConnection: () => void;
  onOpenHistoryEntry: (entry: SearchHistoryEntry) => void;
}

export function DashboardHome({
  connectionStatus,
  history,
  demoPresets,
  onStartSearch,
  onLaunchDemoPreset,
  onOpenApiConnection,
  onOpenHistoryEntry,
}: DashboardHomeProps) {
  const isConnected = connectionStatus?.connected ?? false;

  return (
    <div className="space-y-6">
      {/* Live Disconnected Guard Banner */}
      {!isConnected && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-rose-500/30 bg-rose-950/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-rose-100">
                Live railway availability is not connected. No real ticket availability has been verified.
              </p>
              <p className="mt-0.5 text-xs text-rose-200/80">
                Configure backend environment credentials on the API Connection page or evaluate the Logic 6.0 engine in Demo Mode using fictional schedules.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenApiConnection}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Inspect API Connection</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Primary Hero Focal Panel */}
      <section className="glass-panel rounded-xl p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="font-mono text-xs font-medium text-sky-400">
              Deterministic Indian Railways Availability & Split-Ticket Engine
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl lg:text-4xl">
              Railway AI Finder — Logic 6.0
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Evaluates direct A–C availability first, exhaustively discovers zero-gap Stage 1 split-ticket combinations across the same originating train run, handles overnight midnight and calendar rollovers, and checks Stage 2 extended destinations beyond C only after Stage 1 fails.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onStartSearch(isConnected ? 'live' : 'demo')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isConnected ? 'Start Live Train Search' : 'Open New Train Search'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onStartSearch('demo')}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-400/25 bg-sky-500/10 px-4 py-2.5 text-sm font-medium text-sky-200 transition-colors hover:bg-sky-500/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Launch Demo Mode (Simulated)</span>
              </button>
            </div>
          </div>

          {/* Right Status Summary Table (No nested card boxes — clean hairline grid) */}
          <div className="lg:col-span-5 border-t border-sky-400/12 pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7 space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">Live Provider Status</span>
              <span
                className={`font-mono text-xs font-semibold ${
                  isConnected ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {connectionStatus?.statusLabel ?? 'NOT CONNECTED'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-sky-400/10 pt-3.5 text-sm">
              <span className="text-slate-400">Active Provider Adapter</span>
              <span className="font-mono text-xs text-slate-200 truncate max-w-[210px]">
                {connectionStatus?.adapterType === 'HTTP_EXTERNAL'
                  ? 'External HTTP Adapter'
                  : 'Disconnected Guard'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-sky-400/10 pt-3.5 text-sm">
              <span className="text-slate-400">Saved Searches</span>
              <span className="font-mono text-xs text-slate-200 tabular-nums">
                {history.length}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-sky-400/10 pt-3.5 text-sm">
              <span className="text-slate-400">API Requests (Session)</span>
              <span className="font-mono text-xs text-slate-200 tabular-nums">
                {connectionStatus?.usage.totalRequests ?? 0} total ·{' '}
                {connectionStatus?.usage.cacheHits ?? 0} cached
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Demo Scenarios Showcase */}
      <section className="glass-panel rounded-xl p-6">
        <div className="flex flex-col gap-2 border-b border-sky-400/12 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Logic 6.0 Interactive Demo Scenarios (Simulated Data)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Fictional sample trains designed to demonstrate exact connections vs. overlaps, overnight calendar rollovers, and Stage 2 beyond destination C.
            </p>
          </div>
          <span className="font-mono text-xs text-sky-400 whitespace-nowrap shrink-0">
            SIMULATED · NEVER MIXED WITH LIVE DATA
          </span>
        </div>

        <div className="mt-4 divide-y divide-sky-400/10">
          {demoPresets.map((preset) => (
            <div
              key={preset.trainNumber}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-sky-300">
                  <span>Train {preset.trainNumber}</span>
                  <span className="text-slate-600">·</span>
                  <span>
                    {preset.originStation} → {preset.destinationStation}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span>Run Date {preset.recommendedDate}</span>
                  <span className="text-slate-600">·</span>
                  <span>{preset.passengerCount} Passengers</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100">
                  {preset.scenarioTitle}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {preset.scenarioDescription}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLaunchDemoPreset(preset)}
                aria-label={`Run Demo Scenario Train ${preset.trainNumber}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/25 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
              >
                <span>Run Scenario</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Grid: Recent Searches & Priority Order Reference */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Searches */}
        <section className="glass-panel rounded-xl p-6">
          <div className="flex items-center justify-between border-b border-sky-400/12 pb-3.5">
            <h2 className="text-base font-semibold text-slate-100">
              Recent Search Activity
            </h2>
            <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>

          {history.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-slate-400">
                No train searches executed yet in this workspace.
              </p>
              <button
                type="button"
                onClick={() => onStartSearch('demo')}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-400/25 px-3.5 py-2 text-xs font-medium text-sky-300 hover:bg-sky-500/10 transition-colors cursor-pointer"
              >
                <span>Run Your First Simulated Search</span>
              </button>
            </div>
          ) : (
            <div className="mt-2 divide-y divide-sky-400/10">
              {history.slice(0, 5).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onOpenHistoryEntry(entry)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-sky-500/[0.04] px-2 rounded-md cursor-pointer"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-sky-300">
                      {entry.trainNumber} · {entry.originStation} → {entry.destinationStation}
                      <span className="ml-2 text-slate-400 font-normal">
                        {entry.isSimulated ? 'SIMULATED' : 'LIVE'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Run {entry.journeyDate} · {entry.passengerCount} pax · {entry.bestOutcomeLabel}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Logic 6.0 Priority Rules */}
        <section className="glass-panel rounded-xl p-6">
          <div className="flex items-center justify-between border-b border-sky-400/12 pb-3.5">
            <h2 className="text-base font-semibold text-slate-100">
              Logic 6.0 Deterministic Priority Order
            </h2>
            <Plug className="h-4 w-4 text-sky-400" aria-hidden="true" />
          </div>
          <ol className="mt-4 space-y-2 text-xs text-slate-300">
            <li className="flex gap-2.5">
              <span className="font-mono text-sky-400">01.</span>
              <span>Every passenger (1–6) must hold a confirmed ticket — WL, RAC, and Regret are never confirmed.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-sky-400">02.</span>
              <span>Same exact train number and originating journey run date across overnight rollovers.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-sky-400">03.</span>
              <span>Stage 1 inside A–C first: direct check, then exhaustive 2-ticket and 3+ ticket splits.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-sky-400">04.</span>
              <span>Stage 2 beyond destination C runs only after every viable Stage 1 option fails.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-sky-400">05.</span>
              <span>Permits exact connections (Y = X) and overlaps (Y &lt; X); rejects uncovered gaps (Y &gt; X).</span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono text-sky-400">06.</span>
              <span>Minimizes ticket count first, then minimizes unnecessary overlap. Ticket cost is irrelevant to ranking.</span>
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}
