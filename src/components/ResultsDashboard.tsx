import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatCompactDate, formatDisplayDate } from '../lib/dateRollover';
import type { TicketCombination, TrainSearchResponse } from '../types/railway';
import { RouteVisualizer } from './RouteVisualizer';
import { StatusText } from './StatusText';

interface ResultsDashboardProps {
  result: TrainSearchResponse;
  onSwitchToDemo?: () => void;
}

function formatInr(amount: number | null): string {
  if (amount === null) return 'Not available';
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function ResultsDashboard({
  result,
  onSwitchToDemo,
}: ResultsDashboardProps) {
  const [selectedComboId, setSelectedComboId] = useState<string | null>(
    result.bestCombination?.id ?? null,
  );

  useEffect(() => {
    setSelectedComboId(result.bestCombination?.id ?? null);
  }, [result.searchId, result.bestCombination?.id]);

  const allCombos: TicketCombination[] = [
    ...result.stage1Combinations,
    ...result.stage2Combinations,
  ];
  const inspectedCombo =
    allCombos.find((c) => c.id === selectedComboId) ?? result.bestCombination;

  // Disconnected Live API or error state without train route
  if (result.error && !result.train) {
    return (
      <section className="glass-panel rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-100">
              {result.error.code === 'API_NOT_CONNECTED'
                ? 'Live Railway API Not Connected'
                : 'Unable to Complete Train Search'}
            </h2>
            <p className="text-sm text-rose-200">{result.error.message}</p>
            <ul className="space-y-1.5 pt-2 text-sm text-slate-300 list-disc pl-5">
              {result.deterministicExplanation.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            {result.error.code === 'API_NOT_CONNECTED' && onSwitchToDemo && (
              <div className="pt-3">
                <button
                  type="button"
                  onClick={onSwitchToDemo}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer"
                >
                  <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Test Logic 6.0 in Demo Mode (Simulated)</span>
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="border-t border-sky-400/10 pt-4 text-xs font-mono text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
          <span>Search ID: {result.searchId}</span>
          <span>Timestamp: {new Date(result.timestamp).toLocaleString()}</span>
          <span>Data Source: {result.dataSource}</span>
        </div>
      </section>
    );
  }

  if (!result.train) {
    return null;
  }

  return (
    <div className="space-y-6" data-testid="results-dashboard">
      {/* Top Data Source / Verification Banner */}
      {result.isSimulated ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-sky-400/35 bg-sky-950/45 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" aria-hidden="true" />
            <div>
              <p className="font-mono text-xs font-semibold tracking-wide text-sky-300">
                SIMULATED DEMO MODE — FICTIONAL DATA ONLY
              </p>
              <p className="mt-1 text-sm text-slate-200">
                Live railway availability is not connected. No real ticket availability has been verified. Results below demonstrate Logic 6.0 using fictional sample schedules.
              </p>
            </div>
          </div>
        </div>
      ) : !result.apiConnected ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-950/35 px-5 py-4 text-sm text-rose-200"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <p>
            Live railway availability is not connected. No real ticket availability has been verified.
          </p>
        </div>
      ) : null}

      {/* SECTION F (Focal Anchor) — BEST TICKET COMBINATION */}
      <section
        aria-labelledby="section-f-heading"
        className="glass-panel rounded-xl p-6 sm:p-7"
      >
        <div className="flex flex-col gap-3 border-b border-sky-400/12 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-sky-400">
              Section F · Primary Recommendation
            </p>
            <h2
              id="section-f-heading"
              className="mt-0.5 text-xl font-bold tracking-tight text-slate-50"
            >
              Best Ticket Combination
            </h2>
          </div>
          {result.bestCombination ? (
            <StatusText
              status="CONFIRMED"
              verifiedLive={result.bestCombination.verifiedLive}
              isSimulated={result.bestCombination.isSimulated}
            />
          ) : (
            <StatusText
              status="UNAVAILABLE"
              verifiedLive={false}
              isSimulated={result.isSimulated}
            />
          )}
        </div>

        {result.bestCombination ? (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="text-xs text-slate-400">Discovery Stage</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                  {result.bestCombination.stage === 'STAGE_1_DIRECT'
                    ? 'Stage 1 · Direct A–C'
                    : result.bestCombination.stage === 'STAGE_1_SPLIT'
                      ? 'Stage 1 · Split inside A–C'
                      : 'Stage 2 · Beyond Dest C'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Total Tickets</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                  {result.bestCombination.tickets.length} Ticket
                  {result.bestCombination.tickets.length > 1 ? 's' : ''}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Overlap Span</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                  {result.bestCombination.continuity.overlapStationsTotal === 0
                    ? '0 (Exact Connection)'
                    : `${result.bestCombination.continuity.overlapStationsTotal} station(s) · ${result.bestCombination.continuity.overlapKmTotal} km`}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">
                  Combined Fare (Info Only)
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-200 tabular-nums">
                  {formatInr(result.bestCombination.totalFareInr)}
                </div>
              </div>
            </div>

            {/* Ticket path ribbon */}
            <div className="flex flex-wrap items-center gap-3 border-t border-sky-400/10 pt-4">
              {result.bestCombination.tickets.map((t, idx) => (
                <div key={t.ticketIndex} className="flex items-center gap-3">
                  <div className="text-sm">
                    <span className="font-mono text-xs text-slate-400">
                      T{t.ticketIndex}:{' '}
                    </span>
                    <span className="font-mono font-semibold text-sky-300">
                      {t.fromStationCode}
                    </span>
                    <span className="mx-1.5 text-slate-500">→</span>
                    <span className="font-mono font-semibold text-sky-300">
                      {t.toStationCode}
                    </span>
                    <span className="ml-2 font-mono text-xs text-slate-300">
                      {t.travelClass} · {t.quota}
                    </span>
                  </div>
                  {idx < result.bestCombination!.tickets.length - 1 && (
                    <ArrowRight className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>

            {/* Legal warnings if Stage 2 or class change */}
            {result.bestCombination.continuity.legalWarnings.length > 0 && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-4 py-3 space-y-1.5">
                {result.bestCombination.continuity.legalWarnings.map((warn, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Deterministic Logic 6.0 Decision Trace */}
            <div className="border-t border-sky-400/10 pt-4">
              <h3 className="text-xs font-semibold text-slate-300">
                Deterministic Logic 6.0 Decision Trace
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
                {result.deterministicExplanation.map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-xs text-sky-400 mt-0.5">
                      {String(i + 1).padStart(2, '0')}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3 text-sm text-slate-300">
            <p className="text-rose-200 font-medium">
              No fully confirmed ticket combination was found for all {result.request.passengerCount} passenger(s) on this train run.
            </p>
            <ul className="space-y-1.5 text-slate-400">
              {result.deterministicExplanation.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* SECTION A — TRAIN DETAILS */}
      <section aria-labelledby="section-a-heading" className="glass-panel rounded-xl p-6">
        <p className="text-xs font-medium text-sky-400">Section A</p>
        <h2
          id="section-a-heading"
          className="mt-0.5 text-lg font-semibold text-slate-100"
        >
          Train Details
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4 border-t border-sky-400/10 pt-4">
          <div>
            <div className="text-xs text-slate-400">Train Number & Name</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {result.train.trainNumber}
            </div>
            <div className="text-xs text-slate-300">{result.train.trainName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Originating Run Date</div>
            <div className="mt-1 font-mono text-sm font-semibold text-sky-300">
              {formatDisplayDate(result.train.originatingJourneyDate)}
            </div>
            <div className="text-xs text-slate-400">
              Train origin departure date
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Requested Corridor (A → C)</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {result.train.originStation.stationCode} →{' '}
              {result.train.destinationStation.stationCode}
            </div>
            <div className="text-xs text-slate-400">
              {result.train.segmentRouteAtoC.length} stops ·{' '}
              {result.train.destinationStation.distanceKm -
                result.train.originStation.distanceKm}{' '}
              km
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Passengers · Quota · Classes</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {result.request.passengerCount} Pax · {result.request.quota}
            </div>
            <div className="font-mono text-xs text-slate-400">
              Classes: {result.request.preferredClasses.join(', ')}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — FULL ROUTE VISUALIZATION & SCHEDULE */}
      <section aria-labelledby="section-b-heading" className="glass-panel rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-sky-400">Section B</p>
            <h2
              id="section-b-heading"
              className="mt-0.5 text-lg font-semibold text-slate-100"
            >
              Full Route & Overnight Date Rollover Schedule
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400">
            {result.train.fullRoute.length} total stations ·{' '}
            {result.train.extendedStationsBeyondC.length} beyond {result.train.destinationStation.stationCode}
          </span>
        </div>
        <div className="mt-5">
          <RouteVisualizer
            fullRoute={result.train.fullRoute}
            originCode={result.train.originStation.stationCode}
            destinationCode={result.train.destinationStation.stationCode}
            activeCombination={inspectedCombo}
            originatingJourneyDate={result.train.originatingJourneyDate}
          />
        </div>
      </section>

      {/* SECTION C — DIRECT AVAILABILITY */}
      <section aria-labelledby="section-c-heading" className="glass-panel rounded-xl p-6">
        <p className="text-xs font-medium text-sky-400">Section C</p>
        <h2
          id="section-c-heading"
          className="mt-0.5 text-lg font-semibold text-slate-100"
        >
          Direct Availability ({result.train.originStation.stationCode} →{' '}
          {result.train.destinationStation.stationCode})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sky-400/12 text-xs text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Class</th>
                <th className="py-2.5 px-3 font-medium">Quota</th>
                <th className="py-2.5 px-3 font-medium">Originating Run Date</th>
                <th className="py-2.5 px-3 font-medium">Boarding Date</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium">Provider Detail</th>
                <th className="py-2.5 pl-3 font-medium text-right">Fare (Total)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-400/8">
              {result.directAvailability.map((avail) => (
                <tr
                  key={`${avail.query.travelClass}-${avail.query.quota}`}
                  className="hover:bg-sky-500/[0.04]"
                >
                  <td className="py-2.5 pr-3 font-mono font-semibold text-slate-100">
                    {avail.query.travelClass}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-300">
                    {avail.query.quota}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-300 tabular-nums">
                    {formatCompactDate(avail.query.originatingJourneyDate)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-300 tabular-nums">
                    {formatCompactDate(avail.query.boardingDate)}
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusText
                      status={avail.status}
                      verifiedLive={avail.verifiedLive}
                      isSimulated={avail.isSimulated}
                      compact
                    />
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-400">
                    {avail.rawStatusText}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono text-xs text-slate-200 tabular-nums">
                    {formatInr(avail.totalFareInr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION D & E — STAGE 1 & STAGE 2 COMBINATIONS */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Section D: Stage 1 Combinations */}
        <section aria-labelledby="section-d-heading" className="glass-panel rounded-xl p-6">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-sky-400">Section D</p>
              <h2
                id="section-d-heading"
                className="mt-0.5 text-lg font-semibold text-slate-100"
              >
                Stage 1 Combinations (Within A–C)
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {result.stage1Combinations.length} valid
            </span>
          </div>

          {result.stage1Combinations.length > 0 ? (
            <div className="mt-4 divide-y divide-sky-400/10">
              {result.stage1Combinations.slice(0, 6).map((combo) => {
                const active = inspectedCombo?.id === combo.id;
                return (
                  <button
                    key={combo.id}
                    type="button"
                    onClick={() => setSelectedComboId(combo.id)}
                    className={`w-full py-3 px-2.5 text-left transition-colors cursor-pointer rounded-md ${
                      active ? 'bg-blue-600/15' : 'hover:bg-sky-500/[0.05]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-sky-300">
                        Rank #{combo.rank} · {combo.tickets.length} Ticket
                        {combo.tickets.length > 1 ? 's' : ''}
                      </span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        Overlap: {combo.continuity.overlapStationsTotal} stn ({combo.continuity.overlapKmTotal} km) ·{' '}
                        {formatInr(combo.totalFareInr)}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-slate-200">
                      {combo.tickets
                        .map(
                          (t) =>
                            `${t.fromStationCode}→${t.toStationCode} (${t.travelClass})`,
                        )
                        .join(' + ')}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-400">
              No fully confirmed direct or split combination was found inside{' '}
              {result.train.originStation.stationCode}–{result.train.destinationStation.stationCode}.
            </p>
          )}

          {result.rejectedTraces.length > 0 && (
            <div className="mt-4 border-t border-sky-400/10 pt-3">
              <p className="text-xs font-medium text-slate-400">
                Rejected Uncovered Gaps ({result.metrics.rejectedGapsCount} total)
              </p>
              <ul className="mt-1.5 space-y-1 text-xs text-slate-400">
                {result.rejectedTraces.slice(0, 3).map((trace, i) => (
                  <li key={i} className="font-mono text-[11px] text-rose-300/80">
                    {trace.segmentsLabel} — {trace.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Section E: Stage 2 Extended Destination Combinations */}
        <section aria-labelledby="section-e-heading" className="glass-panel rounded-xl p-6">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-sky-400">Section E</p>
              <h2
                id="section-e-heading"
                className="mt-0.5 text-lg font-semibold text-slate-100"
              >
                Stage 2 Extended Combinations (Beyond C)
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {result.metrics.stage2Triggered
                ? `${result.stage2Combinations.length} valid`
                : 'Not Triggered'}
            </span>
          </div>

          {!result.metrics.stage2Triggered ? (
            <div className="mt-4 flex items-start gap-2.5 text-sm text-slate-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
              <p>
                Stage 2 only runs after all viable Stage 1 options within A–C fail.
                {result.stage1Combinations.length > 0
                  ? ' Stage 1 succeeded, so extended destinations beyond C were skipped.'
                  : ' Stage 2 is disabled in settings or no stations exist beyond destination C.'}
              </p>
            </div>
          ) : result.stage2Combinations.length > 0 ? (
            <div className="mt-4 space-y-3">
              <div className="rounded-lg border border-amber-400/25 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
                Extended tickets terminate beyond {result.train.destinationStation.stationCode}. Booking beyond C does not automatically authorize destination alteration or alighting rules.
              </div>
              <div className="divide-y divide-sky-400/10">
                {result.stage2Combinations.slice(0, 6).map((combo) => {
                  const active = inspectedCombo?.id === combo.id;
                  return (
                    <button
                      key={combo.id}
                      type="button"
                      onClick={() => setSelectedComboId(combo.id)}
                      className={`w-full py-3 px-2.5 text-left transition-colors cursor-pointer rounded-md ${
                        active ? 'bg-blue-600/15' : 'hover:bg-sky-500/[0.05]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-amber-300">
                          Rank #{combo.rank} · Extends to {combo.extendedBeyondStationCode}
                        </span>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {combo.tickets.length} ticket(s) · {formatInr(combo.totalFareInr)}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-xs text-slate-200">
                        {combo.tickets
                          .map(
                            (t) =>
                              `${t.fromStationCode}→${t.toStationCode} (${t.travelClass})`,
                          )
                          .join(' + ')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-400">
              Stage 2 checked stations beyond {result.train.destinationStation.stationCode} (
              {result.train.extendedStationsBeyondC.map((s) => s.stationCode).join(', ')}) and found no confirmed coverage.
            </p>
          )}
        </section>
      </div>

      {/* SECTION G — TICKET-BY-TICKET BREAKDOWN */}
      {inspectedCombo && (
        <section aria-labelledby="section-g-heading" className="glass-panel rounded-xl p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-sky-400">
                Section G · Inspecting Rank #{inspectedCombo.rank}
              </p>
              <h2
                id="section-g-heading"
                className="mt-0.5 text-lg font-semibold text-slate-100"
              >
                Ticket-by-Ticket Breakdown
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400">
              Originating Train Run Date: {inspectedCombo.tickets[0].originatingJourneyDate}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sky-400/12 text-xs text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Ticket</th>
                  <th className="py-2.5 px-3 font-medium">From Station</th>
                  <th className="py-2.5 px-3 font-medium">To Station</th>
                  <th className="py-2.5 px-3 font-medium">Class / Quota</th>
                  <th className="py-2.5 px-3 font-medium">Journey & Boarding Date</th>
                  <th className="py-2.5 px-3 font-medium">Passenger-Wise Confirmation</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Fare</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/10">
                {inspectedCombo.tickets.map((t) => (
                  <tr key={t.ticketIndex} className="align-top">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-sky-300">
                      Ticket #{t.ticketIndex}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-xs font-semibold text-slate-100">
                        {t.fromStationCode}
                      </div>
                      <div className="text-xs text-slate-400">{t.fromStationName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-xs font-semibold text-slate-100">
                        {t.toStationCode}
                        {t.isExtendedBeyondC && (
                          <span className="ml-1.5 text-amber-400">(Beyond C)</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">{t.toStationName}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-200">
                      {t.travelClass} · {t.quota}
                      <div className="text-slate-400">{t.distanceKm} km</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums">
                      <div className="text-slate-200">
                        Run: {formatCompactDate(t.originatingJourneyDate)}
                      </div>
                      <div className="text-sky-300">
                        Board: {formatCompactDate(t.boardingDate)} · {t.boardingTime}
                      </div>
                      <div className="text-slate-400">
                        Alight: {formatCompactDate(t.alightingDate)} · {t.alightingTime}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusText
                        status={t.status}
                        verifiedLive={t.verifiedLive}
                        isSimulated={t.isSimulated}
                        compact
                      />
                      <div className="mt-1.5 space-y-0.5 font-mono text-[11px] text-slate-300">
                        {t.passengerBreakdown.map((p) => (
                          <div key={p.passengerIndex}>
                            P{p.passengerIndex}: {p.detail}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 pl-3 text-right font-mono text-xs tabular-nums">
                      <div className="font-semibold text-slate-100">
                        {formatInr(t.totalFareInr)}
                      </div>
                      {t.farePerPassengerInr !== null && (
                        <div className="text-slate-400">
                          {formatInr(t.farePerPassengerInr)} / pax
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SECTION H — JOURNEY CONTINUITY AUDIT */}
      {inspectedCombo && (
        <section aria-labelledby="section-h-heading" className="glass-panel rounded-xl p-6">
          <p className="text-xs font-medium text-sky-400">Section H</p>
          <h2
            id="section-h-heading"
            className="mt-0.5 text-lg font-semibold text-slate-100"
          >
            Journey Continuity & Legal Coverage Validation
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 border-t border-sky-400/10 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <div className="text-xs text-slate-400">Total Tickets</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {inspectedCombo.continuity.totalTickets}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Overlap</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {inspectedCombo.continuity.hasOverlap
                  ? `${inspectedCombo.continuity.overlapStationsTotal} station span · ${inspectedCombo.continuity.overlapKmTotal} km`
                  : 'None (0 km overlap)'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Uncovered Gap</div>
              <div
                className={`mt-1 font-mono text-sm font-semibold ${
                  inspectedCombo.continuity.hasUncoveredGap
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {inspectedCombo.continuity.hasUncoveredGap
                  ? inspectedCombo.continuity.gapDetails
                  : 'None (Continuous A → C)'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Class Changes</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
                {inspectedCombo.continuity.classChangesCount === 0
                  ? `0 (${inspectedCombo.continuity.classSequence[0]} throughout)`
                  : `${inspectedCombo.continuity.classChangesCount} (${inspectedCombo.continuity.classSequence.join(' → ')})`}
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="text-xs text-slate-400">Legal Coverage Validation</div>
              <div className="mt-1 flex items-center gap-2 text-sm text-slate-200">
                {inspectedCombo.continuity.legalCoverageValid ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                )}
                <span>{inspectedCombo.continuity.legalCoverageSummary}</span>
              </div>
            </div>
          </div>

          {/* Switching station(s) table */}
          <div className="mt-5 border-t border-sky-400/10 pt-4">
            <h3 className="text-xs font-semibold text-slate-300">
              Switching Station, Date & Time
            </h3>
            {inspectedCombo.continuity.switchingPoints.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">
                No seat or ticket switch required — single continuous ticket covers the entire journey.
              </p>
            ) : (
              <div className="mt-2.5 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-sky-400/12 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Transition</th>
                      <th className="py-2 px-3 font-medium">Switching Station</th>
                      <th className="py-2 px-3 font-medium">Switching Date & Time</th>
                      <th className="py-2 px-3 font-medium">Connection Type</th>
                      <th className="py-2 pl-3 font-medium">Class Continuity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/8 font-mono">
                    {inspectedCombo.continuity.switchingPoints.map((sp, i) => (
                      <tr key={i}>
                        <td className="py-2.5 pr-3 text-sky-300">
                          T{sp.betweenTickets[0]} → T{sp.betweenTickets[1]}
                        </td>
                        <td className="py-2.5 px-3 text-slate-100">
                          {sp.stationCode} · <span className="font-sans text-slate-300">{sp.stationName}</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-200 tabular-nums">
                          {formatCompactDate(sp.arrivalDate)} · Arr {sp.arrivalTime} / Dep {sp.departureTime}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200">
                          {sp.connectionType === 'EXACT_CONNECTION'
                            ? 'Exact Connection (Y = X)'
                            : sp.connectionType === 'OVERLAP'
                              ? `Overlap (${sp.overlapStations} stn · ${sp.overlapKm} km)`
                              : 'Authorized Gap'}
                        </td>
                        <td className="py-2.5 pl-3 text-slate-300">
                          {sp.classChange
                            ? `Switch ${sp.fromClass} → ${sp.toClass}`
                            : `Same (${sp.fromClass})`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION I — ALTERNATIVE COMBINATIONS */}
      <section aria-labelledby="section-i-heading" className="glass-panel rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-sky-400">Section I</p>
            <h2
              id="section-i-heading"
              className="mt-0.5 text-lg font-semibold text-slate-100"
            >
              Alternative Combinations
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Select any alternative to inspect its Section G & H breakdown above
          </span>
        </div>

        {result.alternativeCombinations.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">
            No additional ranked alternative combinations were produced for this search.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-sky-400/12 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Rank</th>
                  <th className="py-2 px-3 font-medium">Tickets & Classes</th>
                  <th className="py-2 px-3 font-medium">Count</th>
                  <th className="py-2 px-3 font-medium">Overlap</th>
                  <th className="py-2 px-3 font-medium">Class Changes</th>
                  <th className="py-2 px-3 font-medium text-right">Fare (Info)</th>
                  <th className="py-2 pl-3 font-medium text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/8">
                {result.alternativeCombinations.map((alt) => {
                  const selected = inspectedCombo?.id === alt.id;
                  return (
                    <tr
                      key={alt.id}
                      className={selected ? 'bg-blue-600/15' : 'hover:bg-sky-500/[0.04]'}
                    >
                      <td className="py-2.5 pr-3 font-mono font-semibold text-sky-300">
                        #{alt.rank}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-200">
                        {alt.tickets
                          .map(
                            (t) =>
                              `${t.fromStationCode}→${t.toStationCode} (${t.travelClass})`,
                          )
                          .join(' + ')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums">
                        {alt.tickets.length}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums">
                        {alt.continuity.overlapStationsTotal} stn ({alt.continuity.overlapKmTotal} km)
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums">
                        {alt.continuity.classChangesCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                        {formatInr(alt.totalFareInr)}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedComboId(alt.id)}
                          className="text-xs font-medium text-sky-400 hover:text-sky-300 underline underline-offset-2 cursor-pointer"
                        >
                          {selected ? 'Inspecting' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION J — SEARCH TIMESTAMP, DATA SOURCE & REQUEST AUDIT */}
      <section aria-labelledby="section-j-heading" className="glass-panel rounded-xl p-6">
        <p className="text-xs font-medium text-sky-400">Section J</p>
        <h2
          id="section-j-heading"
          className="mt-0.5 text-lg font-semibold text-slate-100"
        >
          Search Timestamp, Data Source & Engine Audit
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-sky-400/10 pt-4 sm:grid-cols-2 lg:grid-cols-4 font-mono text-xs tabular-nums">
          <div>
            <div className="font-sans text-slate-400">Search Timestamp</div>
            <div className="mt-1 text-slate-200">
              {new Date(result.timestamp).toLocaleString()}
            </div>
            <div className="text-slate-500">ID: {result.searchId}</div>
          </div>
          <div>
            <div className="font-sans text-slate-400">Data Source</div>
            <div className="mt-1 text-slate-200">{result.dataSource}</div>
            <div className={result.verifiedLive ? 'text-emerald-400' : 'text-sky-300'}>
              {result.verifiedLive
                ? 'Verified Live Provider Response'
                : 'Not Verified Live (Simulated Demo)'}
            </div>
          </div>
          <div>
            <div className="font-sans text-slate-400">Provider Requests & Budget</div>
            <div className="mt-1 text-slate-200">
              {result.metrics.requestsIssued} / {result.metrics.maxRequestsLimit} queries
            </div>
            <div className="text-slate-400">
              Cache hits: {result.metrics.cacheHits} · Deduped: {result.metrics.deduplicatedQueries}
            </div>
          </div>
          <div>
            <div className="font-sans text-slate-400">Execution & Evaluation</div>
            <div className="mt-1 text-slate-200">
              {result.metrics.executionTimeMs} ms
            </div>
            <div className="text-slate-400">
              Stage 1 checks: {result.metrics.stage1EvaluatedCount} · Stage 2:{' '}
              {result.metrics.stage2EvaluatedCount}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
