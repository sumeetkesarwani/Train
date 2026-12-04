import type { ResolvedStationStop, TicketCombination } from '../types/railway';

interface RouteVisualizerProps {
  fullRoute: ResolvedStationStop[];
  originCode: string;
  destinationCode: string;
  activeCombination: TicketCombination | null;
  originatingJourneyDate: string;
}

/**
 * Interactive railway corridor schematic + full route timetable (Section B).
 * Clearly visualizes:
 * - Station A (Origin) and Station C (Actual Destination)
 * - Active ticket coverage spans, switching stations, and overlap windows
 * - Stage 2 extended stops beyond C
 * - Exact calendar dates and 24h times for every arrival/departure, flagging midnight/date rollovers
 */
export function RouteVisualizer({
  fullRoute,
  originCode,
  destinationCode,
  activeCombination,
  originatingJourneyDate,
}: RouteVisualizerProps) {
  const originStop = fullRoute.find((s) => s.stationCode === originCode);
  const destStop = fullRoute.find((s) => s.stationCode === destinationCode);
  const originSeq = originStop?.sequence ?? 1;
  const destSeq = destStop?.sequence ?? fullRoute.length;

  const switchingCodes = new Set<string>();
  const overlapSeqs = new Set<number>();

  if (activeCombination) {
    for (let i = 0; i < activeCombination.tickets.length - 1; i++) {
      const prev = activeCombination.tickets[i];
      const next = activeCombination.tickets[i + 1];
      switchingCodes.add(prev.toStationCode);
      switchingCodes.add(next.fromStationCode);
      if (next.fromSequence < prev.toSequence) {
        for (let seq = next.fromSequence; seq <= prev.toSequence; seq++) {
          overlapSeqs.add(seq);
        }
      }
    }
  }

  const extendedEndSeq =
    activeCombination?.stage === 'STAGE_2_EXTENDED'
      ? activeCombination.tickets[activeCombination.tickets.length - 1].toSequence
      : null;

  return (
    <div className="space-y-6">
      {/* Horizontal Futuristic Railway Track Schematic */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[680px] px-2 pt-3 pb-2">
          {/* Track legend */}
          <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden="true" />
              Origin A / Dest C
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
              Switching Station
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
              Overlap / Extended Beyond C
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-mono text-slate-300">
              Originating Run Date: {originatingJourneyDate}
            </span>
          </div>

          {/* Rail line and station nodes */}
          <div className="relative flex items-start justify-between gap-2">
            {/* Base track bar */}
            <div
              className="pointer-events-none absolute top-[13px] right-4 left-4 h-[2px] bg-slate-700/80"
              aria-hidden="true"
            />

            {fullRoute.map((stop, idx) => {
              const isOrigin = stop.stationCode === originCode;
              const isDest = stop.stationCode === destinationCode;
              const isInsideAC =
                stop.sequence >= originSeq && stop.sequence <= destSeq;
              const isSwitching =
                switchingCodes.has(stop.stationCode) && !isOrigin && !isDest;
              const isOverlap = overlapSeqs.has(stop.sequence);
              const isExtendedSelected =
                extendedEndSeq !== null &&
                stop.sequence > destSeq &&
                stop.sequence <= extendedEndSeq;
              const isRollover =
                (stop.arrivalDate !== null &&
                  stop.arrivalDate !== originatingJourneyDate) ||
                (stop.departureDate !== null &&
                  stop.departureDate !== originatingJourneyDate);

              const nextStop = fullRoute[idx + 1];
              const segmentActive =
                nextStop &&
                stop.sequence >= originSeq &&
                nextStop.sequence <= (extendedEndSeq ?? destSeq);
              const segmentExtended =
                nextStop &&
                extendedEndSeq !== null &&
                stop.sequence >= destSeq &&
                nextStop.sequence <= extendedEndSeq;

              let nodeColor = 'bg-slate-800 border-slate-600';
              if (isOrigin || isDest) {
                nodeColor = 'bg-sky-500 border-sky-200 ring-4 ring-sky-500/20';
              } else if (isExtendedSelected) {
                nodeColor = 'bg-amber-400 border-amber-100 ring-4 ring-amber-400/20';
              } else if (isSwitching) {
                nodeColor = 'bg-emerald-400 border-emerald-100 ring-4 ring-emerald-400/20';
              } else if (isOverlap) {
                nodeColor = 'bg-amber-400/90 border-amber-200';
              } else if (isInsideAC) {
                nodeColor = 'bg-sky-400/75 border-sky-200/80';
              }

              return (
                <div
                  key={stop.stationCode}
                  className="relative flex flex-1 flex-col items-center text-center"
                >
                  {/* Active track segment connector to next stop */}
                  {nextStop && segmentActive && (
                    <div
                      className={`pointer-events-none absolute top-[12px] left-1/2 h-[4px] w-full ${
                        segmentExtended
                          ? 'bg-amber-400/80'
                          : 'bg-gradient-to-r from-sky-500 to-blue-500'
                      }`}
                      aria-hidden="true"
                    />
                  )}

                  {/* Station node */}
                  <div
                    className={`relative z-10 h-7 w-7 rounded-full border-2 flex items-center justify-center font-mono text-[10px] font-semibold ${
                      isOrigin || isDest || isSwitching || isExtendedSelected
                        ? 'text-slate-950'
                        : 'text-slate-200'
                    } ${nodeColor}`}
                    title={`${stop.stationCode} — ${stop.stationName}`}
                  >
                    {stop.sequence}
                  </div>

                  {/* Station code & role */}
                  <div className="mt-2.5 flex flex-col items-center">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        isOrigin || isDest
                          ? 'text-sky-300'
                          : isExtendedSelected
                            ? 'text-amber-300'
                            : isSwitching
                              ? 'text-emerald-300'
                              : 'text-slate-200'
                      }`}
                    >
                      {stop.stationCode}
                    </span>
                    <span className="mt-0.5 max-w-[100px] truncate text-[11px] text-slate-400">
                      {isOrigin
                        ? 'Origin A'
                        : isDest
                          ? 'Dest C'
                          : isExtendedSelected && stop.sequence === extendedEndSeq
                            ? 'Ext. Target'
                            : isSwitching
                              ? 'Switch'
                              : `${stop.distanceKm} km`}
                    </span>
                    <span className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                      {stop.departureTime ?? stop.arrivalTime ?? '—'}
                    </span>
                    {isRollover && (
                      <span className="mt-0.5 font-mono text-[10px] text-sky-400 tabular-nums">
                        +Day {stop.dayNumber}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full Route Station Table (Section B) */}
      <div className="overflow-x-auto border-t border-sky-400/10 pt-4">
        <table className="w-full min-w-[740px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-sky-400/12 text-xs text-slate-400">
              <th className="py-2.5 pr-3 font-medium">Seq</th>
              <th className="py-2.5 px-3 font-medium">Code</th>
              <th className="py-2.5 px-3 font-medium">Station Name</th>
              <th className="py-2.5 px-3 font-medium text-right">Distance</th>
              <th className="py-2.5 px-3 font-medium">Arrival (Date · Time)</th>
              <th className="py-2.5 px-3 font-medium">Departure (Date · Time)</th>
              <th className="py-2.5 pl-3 font-medium text-right">Run Day</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sky-400/8">
            {fullRoute.map((stop) => {
              const isOrigin = stop.stationCode === originCode;
              const isDest = stop.stationCode === destinationCode;
              const isExtended = stop.sequence > destSeq;
              const isSwitching =
                switchingCodes.has(stop.stationCode) && !isOrigin && !isDest;
              const crossesMidnightAtHalt =
                stop.arrivalDate &&
                stop.departureDate &&
                stop.arrivalDate !== stop.departureDate;

              return (
                <tr
                  key={stop.stationCode}
                  className={`transition-colors hover:bg-sky-500/[0.04] ${
                    isOrigin || isDest ? 'bg-sky-500/[0.06]' : ''
                  }`}
                >
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-400 tabular-nums">
                    {String(stop.sequence).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs font-semibold text-sky-300">
                    {stop.stationCode}
                  </td>
                  <td className="py-2.5 px-3 text-slate-200">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span>{stop.stationName}</span>
                      {isOrigin && (
                        <span className="font-mono text-[11px] text-sky-400">
                          · Origin A
                        </span>
                      )}
                      {isDest && (
                        <span className="font-mono text-[11px] text-sky-400">
                          · Actual Dest C
                        </span>
                      )}
                      {isSwitching && (
                        <span className="font-mono text-[11px] text-emerald-400">
                          · Switch Station
                        </span>
                      )}
                      {isExtended && (
                        <span className="font-mono text-[11px] text-amber-400/90">
                          · Beyond C
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {stop.distanceKm} km
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-300 tabular-nums">
                    {stop.arrivalDisplay}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-300 tabular-nums">
                    <span>{stop.departureDisplay}</span>
                    {crossesMidnightAtHalt && (
                      <span className="ml-2 text-[11px] text-sky-400">
                        (Midnight Rollover)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                    Day {stop.dayNumber}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
