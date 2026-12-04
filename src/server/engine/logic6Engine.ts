import crypto from 'node:crypto';
import { getSegmentRunDates } from '../../lib/dateRollover';
import { sanitizeLimits } from '../../lib/validation';
import type {
  AvailabilityQuery,
  AvailabilityResult,
  EngineAuditMetrics,
  JourneyContinuityAudit,
  RejectedCombinationTrace,
  ResolvedStationStop,
  SearchLimitsConfig,
  SwitchingPoint,
  TicketCombination,
  TicketSegment,
  TrainSchedule,
  TrainSearchRequest,
  TrainSearchResponse,
  TravelClass,
} from '../../types/railway';

export interface EngineAvailabilityFetcher {
  fetchAvailability(query: AvailabilityQuery): Promise<{
    result: AvailabilityResult;
    fromCache: boolean;
  }>;
}

/**
 * Matches user station input (code like "SMA" or name like "Alpha") against the train schedule.
 */
export function resolveStationInSchedule(
  stops: ResolvedStationStop[],
  queryText: string,
): ResolvedStationStop | null {
  const normalized = queryText.trim().toUpperCase();
  if (!normalized) return null;

  // 1. Exact station code match
  const byCode = stops.find((s) => s.stationCode.toUpperCase() === normalized);
  if (byCode) return byCode;

  // 2. Exact station name match
  const byExactName = stops.find((s) => s.stationName.toUpperCase() === normalized);
  if (byExactName) return byExactName;

  // 3. Substring match on station name or "CODE - Name" format
  const byPartial = stops.find(
    (s) =>
      s.stationName.toUpperCase().includes(normalized) ||
      normalized.includes(s.stationCode.toUpperCase()),
  );
  return byPartial ?? null;
}

/**
 * Strict confirmation gate: NEVER treats WAITLIST, RAC, REGRET, UNAVAILABLE,
 * NOT CHECKED, API ERROR, or partial seat counts as confirmed.
 */
export function isStrictlyConfirmedForAll(
  result: AvailabilityResult,
  passengerCount: number,
): boolean {
  return (
    result.status === 'CONFIRMED' &&
    result.allPassengersConfirmed === true &&
    result.confirmedSeatsAvailable >= passengerCount &&
    result.passengerBreakdown.length === passengerCount &&
    result.passengerBreakdown.every((p) => p.status === 'CONFIRMED')
  );
}

/**
 * Deterministic Logic 6.0 comparator.
 * Priority:
 *  1. Stage 1 Direct < Stage 1 Split < Stage 2 Extended
 *  2. Zero uncovered gaps (authorized gaps ranked below gapless coverage)
 *  3. Minimize total tickets
 *  4. Minimize overlap (stations, then km)
 *  5. Minimize extension beyond C (Stage 2)
 *  6. Minimize class changes
 *  7. Preferred class order
 *
 * CRITICAL: Cost / Fare is strictly irrelevant and NEVER used in ranking.
 */
export function compareLogic6Combinations(
  a: TicketCombination,
  b: TicketCombination,
  preferredClasses: TravelClass[],
  destCSequence: number,
): number {
  const stageWeight = (stage: TicketCombination['stage']): number => {
    if (stage === 'STAGE_1_DIRECT') return 0;
    if (stage === 'STAGE_1_SPLIT') return 1;
    return 2;
  };

  const stageDiff = stageWeight(a.stage) - stageWeight(b.stage);
  if (stageDiff !== 0) return stageDiff;

  const gapDiff =
    Number(a.continuity.hasUncoveredGap) - Number(b.continuity.hasUncoveredGap);
  if (gapDiff !== 0) return gapDiff;

  const ticketCountDiff = a.tickets.length - b.tickets.length;
  if (ticketCountDiff !== 0) return ticketCountDiff;

  const overlapStationsDiff =
    a.continuity.overlapStationsTotal - b.continuity.overlapStationsTotal;
  if (overlapStationsDiff !== 0) return overlapStationsDiff;

  const overlapKmDiff =
    a.continuity.overlapKmTotal - b.continuity.overlapKmTotal;
  if (overlapKmDiff !== 0) return overlapKmDiff;

  // For Stage 2, minimize how far past actual destination C the final ticket extends
  const aExtraSeq = Math.max(
    0,
    a.tickets[a.tickets.length - 1].toSequence - destCSequence,
  );
  const bExtraSeq = Math.max(
    0,
    b.tickets[b.tickets.length - 1].toSequence - destCSequence,
  );
  if (aExtraSeq !== bExtraSeq) return aExtraSeq - bExtraSeq;

  const classChangeDiff =
    a.continuity.classChangesCount - b.continuity.classChangesCount;
  if (classChangeDiff !== 0) return classChangeDiff;

  // Tie-breaker: user's preferred class order on the primary ticket
  const aPref = preferredClasses.indexOf(a.tickets[0].travelClass);
  const bPref = preferredClasses.indexOf(b.tickets[0].travelClass);
  if (aPref !== bPref) return aPref - bPref;

  return a.id.localeCompare(b.id);
}

function buildTicketSegment(
  ticketIndex: number,
  fromStop: ResolvedStationStop,
  toStop: ResolvedStationStop,
  avail: AvailabilityResult,
  destCSequence: number,
): TicketSegment {
  const dates = getSegmentRunDates(
    avail.query.originatingJourneyDate,
    fromStop,
    toStop,
  );
  return {
    ticketIndex,
    fromStationCode: fromStop.stationCode,
    fromStationName: fromStop.stationName,
    fromSequence: fromStop.sequence,
    toStationCode: toStop.stationCode,
    toStationName: toStop.stationName,
    toSequence: toStop.sequence,
    distanceKm: Math.max(0, toStop.distanceKm - fromStop.distanceKm),
    travelClass: avail.query.travelClass,
    quota: avail.query.quota,
    originatingJourneyDate: dates.originatingJourneyDate,
    boardingDate: dates.boardingDate,
    boardingTime: dates.boardingTime,
    alightingDate: dates.alightingDate,
    alightingTime: dates.alightingTime,
    status: avail.status,
    rawStatusText: avail.rawStatusText,
    confirmedSeatsAvailable: avail.confirmedSeatsAvailable,
    allPassengersConfirmed: avail.allPassengersConfirmed,
    passengerBreakdown: avail.passengerBreakdown,
    farePerPassengerInr: avail.farePerPassengerInr,
    totalFareInr: avail.totalFareInr,
    isSimulated: avail.isSimulated,
    verifiedLive: avail.verifiedLive,
    isExtendedBeyondC: toStop.sequence > destCSequence,
  };
}

function auditContinuity(
  tickets: TicketSegment[],
  stopsBySequence: Map<number, ResolvedStationStop>,
  originA: ResolvedStationStop,
  destC: ResolvedStationStop,
  stage: TicketCombination['stage'],
  limits: SearchLimitsConfig,
): JourneyContinuityAudit {
  let overlapStationsTotal = 0;
  let overlapKmTotal = 0;
  let hasUncoveredGap = false;
  let gapDetails: string | null = null;
  let classChangesCount = 0;
  const switchingPoints: SwitchingPoint[] = [];
  const legalWarnings: string[] = [];

  for (let i = 0; i < tickets.length - 1; i++) {
    const prev = tickets[i];
    const next = tickets[i + 1];
    const classChange = prev.travelClass !== next.travelClass;
    if (classChange) {
      classChangesCount += 1;
    }

    if (next.fromSequence === prev.toSequence) {
      const swStop = stopsBySequence.get(prev.toSequence);
      switchingPoints.push({
        betweenTickets: [prev.ticketIndex, next.ticketIndex],
        stationCode: prev.toStationCode,
        stationName: prev.toStationName,
        arrivalDate: swStop?.arrivalDate ?? prev.alightingDate,
        arrivalTime: swStop?.arrivalTime ?? prev.alightingTime,
        departureDate: swStop?.departureDate ?? next.boardingDate,
        departureTime: swStop?.departureTime ?? next.boardingTime,
        connectionType: 'EXACT_CONNECTION',
        overlapStations: 0,
        overlapKm: 0,
        classChange,
        fromClass: prev.travelClass,
        toClass: next.travelClass,
      });
    } else if (next.fromSequence < prev.toSequence) {
      const ovStations = prev.toSequence - next.fromSequence;
      const fromOvStop = stopsBySequence.get(next.fromSequence);
      const toOvStop = stopsBySequence.get(prev.toSequence);
      const ovKm =
        fromOvStop && toOvStop
          ? Math.max(0, toOvStop.distanceKm - fromOvStop.distanceKm)
          : 0;
      overlapStationsTotal += ovStations;
      overlapKmTotal += ovKm;

      // Passenger switches seats/berths at next.fromStation (where Ticket 2 starts)
      // or anywhere inside the overlap span [next.fromStation .. prev.toStation].
      switchingPoints.push({
        betweenTickets: [prev.ticketIndex, next.ticketIndex],
        stationCode: `${next.fromStationCode}–${prev.toStationCode}`,
        stationName: `${next.fromStationName} to ${prev.toStationName} (Overlap Window)`,
        arrivalDate: fromOvStop?.arrivalDate ?? next.boardingDate,
        arrivalTime: fromOvStop?.arrivalTime ?? next.boardingTime,
        departureDate: fromOvStop?.departureDate ?? next.boardingDate,
        departureTime: fromOvStop?.departureTime ?? next.boardingTime,
        connectionType: 'OVERLAP',
        overlapStations: ovStations,
        overlapKm: ovKm,
        classChange,
        fromClass: prev.travelClass,
        toClass: next.travelClass,
      });
    } else {
      hasUncoveredGap = true;
      gapDetails = `Uncovered gap between ${prev.toStationCode} (seq ${prev.toSequence}) and ${next.fromStationCode} (seq ${next.fromSequence}).`;
      const gapStartStop = stopsBySequence.get(prev.toSequence);
      switchingPoints.push({
        betweenTickets: [prev.ticketIndex, next.ticketIndex],
        stationCode: `${prev.toStationCode}→${next.fromStationCode}`,
        stationName: `Gap Segment (${prev.toStationCode} to ${next.fromStationCode})`,
        arrivalDate: gapStartStop?.arrivalDate ?? prev.alightingDate,
        arrivalTime: gapStartStop?.arrivalTime ?? prev.alightingTime,
        departureDate: next.boardingDate,
        departureTime: next.boardingTime,
        connectionType: 'AUTHORIZED_GAP',
        overlapStations: 0,
        overlapKm: 0,
        classChange,
        fromClass: prev.travelClass,
        toClass: next.travelClass,
      });
      if (limits.allowIndependentGapAuthority) {
        legalWarnings.push(
          `Gap between ${prev.toStationCode} and ${next.fromStationCode} relies on independently declared travel authority${limits.independentGapAuthorityNote ? ` (${limits.independentGapAuthorityNote})` : ''}.`,
        );
      }
    }
  }

  const coversOrigin = tickets[0].fromSequence <= originA.sequence;
  const lastTicket = tickets[tickets.length - 1];
  const coversDestination = lastTicket.toSequence >= destC.sequence;

  if (stage === 'STAGE_2_EXTENDED' || lastTicket.toSequence > destC.sequence) {
    legalWarnings.push(
      `Stage 2 Extended Destination Notice: Ticket terminates at ${lastTicket.toStationCode} (${lastTicket.toStationName}) beyond requested destination ${destC.stationCode}. Booking beyond ${destC.stationCode} does NOT automatically authorize destination alteration or alighting rules—verify Indian Railways ticketing conditions before purchase.`,
    );
  }

  if (classChangesCount > 0) {
    legalWarnings.push(
      `Passenger must change travel class ${classChangesCount} time(s) during the journey (${tickets.map((t) => t.travelClass).join(' → ')}).`,
    );
  }

  const legalCoverageValid =
    coversOrigin &&
    coversDestination &&
    (!hasUncoveredGap || limits.allowIndependentGapAuthority);

  let legalCoverageSummary = 'Complete continuous legal coverage from A to C on the same train run.';
  if (!legalCoverageValid) {
    legalCoverageSummary = 'Incomplete legal coverage: uncovered gap or missing endpoint.';
  } else if (stage === 'STAGE_2_EXTENDED') {
    legalCoverageSummary = `Covers ${originA.stationCode}→${destC.stationCode} via extended destination ${lastTicket.toStationCode} (manual rule verification required).`;
  } else if (hasUncoveredGap && limits.allowIndependentGapAuthority) {
    legalCoverageSummary =
      'Gap present — allowed only with independent valid railway travel authority.';
  } else if (overlapStationsTotal > 0) {
    legalCoverageSummary = `Continuous A→C coverage with ${overlapStationsTotal} overlapping station span (${overlapKmTotal} km).`;
  }

  return {
    totalTickets: tickets.length,
    hasOverlap: overlapStationsTotal > 0,
    overlapStationsTotal,
    overlapKmTotal,
    switchingPoints,
    hasUncoveredGap,
    gapDetails,
    legalCoverageValid,
    legalCoverageSummary,
    legalWarnings,
    classChangesCount,
    classSequence: tickets.map((t) => t.travelClass),
  };
}

function buildCombinationObject(
  stage: TicketCombination['stage'],
  tickets: TicketSegment[],
  stopsBySequence: Map<number, ResolvedStationStop>,
  originA: ResolvedStationStop,
  destC: ResolvedStationStop,
  limits: SearchLimitsConfig,
): TicketCombination {
  const continuity = auditContinuity(
    tickets,
    stopsBySequence,
    originA,
    destC,
    stage,
    limits,
  );

  const allFaresKnown = tickets.every((t) => t.totalFareInr !== null);
  const totalFareInr = allFaresKnown
    ? tickets.reduce((sum, t) => sum + (t.totalFareInr ?? 0), 0)
    : null;

  const lastTicket = tickets[tickets.length - 1];
  const isExtended = lastTicket.toSequence > destC.sequence;

  const id = tickets
    .map((t) => `${t.fromStationCode}-${t.toStationCode}:${t.travelClass}`)
    .join('|');

  let logicSummary = '';
  if (stage === 'STAGE_1_DIRECT') {
    logicSummary = `Direct confirmed ticket ${originA.stationCode} → ${destC.stationCode} in ${tickets[0].travelClass} for all passengers.`;
  } else if (stage === 'STAGE_1_SPLIT') {
    const connText =
      continuity.overlapStationsTotal === 0
        ? 'exact connection (0 overlap)'
        : `${continuity.overlapStationsTotal} overlapping station span (${continuity.overlapKmTotal} km)`;
    logicSummary = `Stage 1 ${tickets.length}-ticket split inside ${originA.stationCode}–${destC.stationCode} with ${connText}.`;
  } else {
    logicSummary = `Stage 2 fallback extending to ${lastTicket.toStationCode} (${tickets.length} ticket${tickets.length > 1 ? 's' : ''}) after all Stage 1 options failed.`;
  }

  return {
    id,
    stage,
    rank: 0,
    tickets,
    allPassengersConfirmed: tickets.every((t) => t.allPassengersConfirmed),
    verifiedLive: tickets.every((t) => t.verifiedLive),
    isSimulated: tickets.some((t) => t.isSimulated),
    totalFareInr,
    continuity,
    extendedBeyondStationCode: isExtended ? lastTicket.toStationCode : null,
    extendedBeyondStationName: isExtended ? lastTicket.toStationName : null,
    logicSummary,
  };
}

/**
 * Core deterministic Logic 6.0 Ticket-Combination Search Engine.
 */
export async function runLogic6Search(params: {
  request: TrainSearchRequest;
  schedule: TrainSchedule;
  fetcher: EngineAvailabilityFetcher;
  apiConnected: boolean;
  disconnectedNotice?: string;
}): Promise<TrainSearchResponse> {
  const startedAt = Date.now();
  const { request, schedule, fetcher, apiConnected, disconnectedNotice } = params;
  const limits = sanitizeLimits(request.limits);
  const searchId = `L6-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const timestamp = new Date().toISOString();

  const originA = resolveStationInSchedule(schedule.stops, request.originStation);
  const destC = resolveStationInSchedule(schedule.stops, request.destinationStation);

  const metrics: EngineAuditMetrics = {
    requestsIssued: 0,
    cacheHits: 0,
    deduplicatedQueries: 0,
    maxRequestsLimit: limits.maxRequests,
    budgetExhausted: false,
    stage1EvaluatedCount: 0,
    stage2Triggered: false,
    stage2EvaluatedCount: 0,
    rejectedGapsCount: 0,
    executionTimeMs: 0,
  };

  if (!originA || !destC) {
    const missing = [!originA ? `Origin "${request.originStation}"` : '', !destC ? `Destination "${request.destinationStation}"` : '']
      .filter(Boolean)
      .join(' and ');
    return {
      searchId,
      timestamp,
      mode: request.mode,
      isSimulated: schedule.isSimulated,
      verifiedLive: !schedule.isSimulated && apiConnected,
      dataSource: schedule.dataSource,
      apiConnected,
      disconnectedNotice,
      request,
      train: null,
      directAvailability: [],
      stage1Combinations: [],
      stage2Combinations: [],
      bestCombination: null,
      alternativeCombinations: [],
      rejectedTraces: [],
      deterministicExplanation: [
        `${missing} could not be matched on train ${schedule.trainNumber} (${schedule.trainName}).`,
        `Available stations on this train route: ${schedule.stops.map((s) => s.stationCode).join(' → ')}.`,
      ],
      metrics: { ...metrics, executionTimeMs: Date.now() - startedAt },
      error: {
        code: 'STATION_NOT_ON_ROUTE',
        message: `${missing} not found on train ${schedule.trainNumber} route.`,
      },
    };
  }

  const idxA = schedule.stops.findIndex((s) => s.sequence === originA.sequence);
  const idxC = schedule.stops.findIndex((s) => s.sequence === destC.sequence);

  if (idxA >= idxC) {
    return {
      searchId,
      timestamp,
      mode: request.mode,
      isSimulated: schedule.isSimulated,
      verifiedLive: !schedule.isSimulated && apiConnected,
      dataSource: schedule.dataSource,
      apiConnected,
      disconnectedNotice,
      request,
      train: null,
      directAvailability: [],
      stage1Combinations: [],
      stage2Combinations: [],
      bestCombination: null,
      alternativeCombinations: [],
      rejectedTraces: [],
      deterministicExplanation: [
        `Station order error: ${originA.stationCode} (stop #${originA.sequence}) does not precede ${destC.stationCode} (stop #${destC.sequence}) on train ${schedule.trainNumber}.`,
      ],
      metrics: { ...metrics, executionTimeMs: Date.now() - startedAt },
      error: {
        code: 'INVALID_STATION_ORDER',
        message: `Origin ${originA.stationCode} must come before destination ${destC.stationCode} along train ${schedule.trainNumber}'s direction of travel.`,
      },
    };
  }

  const segmentRouteAtoC = schedule.stops.slice(idxA, idxC + 1);
  const extendedStationsBeyondC = schedule.stops.slice(idxC + 1);
  const stopsBySequence = new Map<number, ResolvedStationStop>();
  for (const s of schedule.stops) {
    stopsBySequence.set(s.sequence, s);
  }

  // Local per-search deduplication map so the engine never queries the same (from, to, class) twice
  const localMemo = new Map<string, AvailabilityResult>();
  const rejectedTraces: RejectedCombinationTrace[] = [];

  async function querySegment(
    fromStop: ResolvedStationStop,
    toStop: ResolvedStationStop,
    travelClass: TravelClass,
  ): Promise<AvailabilityResult | null> {
    const key = `${fromStop.stationCode}-${toStop.stationCode}-${travelClass}`;
    const memoHit = localMemo.get(key);
    if (memoHit) {
      metrics.deduplicatedQueries += 1;
      return memoHit;
    }

    if (metrics.requestsIssued >= limits.maxRequests) {
      metrics.budgetExhausted = true;
      return null;
    }

    const dates = getSegmentRunDates(
      schedule.originatingJourneyDate,
      fromStop,
      toStop,
    );

    const query: AvailabilityQuery = {
      trainNumber: schedule.trainNumber,
      fromStation: fromStop.stationCode,
      toStation: toStop.stationCode,
      originatingJourneyDate: schedule.originatingJourneyDate,
      boardingDate: dates.boardingDate,
      travelClass,
      quota: request.quota,
      passengerCount: request.passengerCount,
    };

    metrics.requestsIssued += 1;
    const { result, fromCache } = await fetcher.fetchAvailability(query);
    if (fromCache) {
      metrics.cacheHits += 1;
    }
    localMemo.set(key, result);
    return result;
  }

  // Helper: fetch all preferred classes for a (from, to) leg and return strictly confirmed results
  async function getConfirmedResultsForLeg(
    fromStop: ResolvedStationStop,
    toStop: ResolvedStationStop,
  ): Promise<AvailabilityResult[]> {
    const confirmed: AvailabilityResult[] = [];
    for (const travelClass of request.preferredClasses) {
      const res = await querySegment(fromStop, toStop, travelClass);
      if (!res) break;
      if (isStrictlyConfirmedForAll(res, request.passengerCount)) {
        confirmed.push(res);
      }
    }
    return confirmed;
  }

  const deterministicExplanation: string[] = [];
  deterministicExplanation.push(
    `Train ${schedule.trainNumber} (${schedule.trainName}) originating run date anchored to ${schedule.originatingJourneyDate}. Requested journey: ${originA.stationCode} → ${destC.stationCode} for ${request.passengerCount} passenger(s) in [${request.preferredClasses.join(', ')}] under ${request.quota} quota.`,
  );

  // =========================================================================
  // STAGE 1A — DIRECT A → C CHECK FIRST
  // =========================================================================
  const directAvailability: AvailabilityResult[] = [];
  const directConfirmedCombinations: TicketCombination[] = [];

  for (const travelClass of request.preferredClasses) {
    const res = await querySegment(originA, destC, travelClass);
    if (!res) break;
    directAvailability.push(res);
    metrics.stage1EvaluatedCount += 1;

    if (isStrictlyConfirmedForAll(res, request.passengerCount)) {
      const seg = buildTicketSegment(1, originA, destC, res, destC.sequence);
      directConfirmedCombinations.push(
        buildCombinationObject(
          'STAGE_1_DIRECT',
          [seg],
          stopsBySequence,
          originA,
          destC,
          limits,
        ),
      );
    }
  }

  if (directConfirmedCombinations.length > 0) {
    directConfirmedCombinations.sort((a, b) =>
      compareLogic6Combinations(a, b, request.preferredClasses, destC.sequence),
    );
    directConfirmedCombinations.forEach((c, i) => {
      c.rank = i + 1;
    });

    const best = directConfirmedCombinations[0];
    deterministicExplanation.push(
      `Stage 1 Direct Check succeeded: ${best.tickets[0].fromStationCode} → ${best.tickets[0].toStationCode} (${best.tickets[0].travelClass}) confirms all ${request.passengerCount} passenger(s). Returned immediately as best result; split search and Stage 2 beyond destination were not required.`,
    );

    return {
      searchId,
      timestamp,
      mode: request.mode,
      isSimulated: schedule.isSimulated,
      verifiedLive: !schedule.isSimulated && apiConnected && best.verifiedLive,
      dataSource: schedule.dataSource,
      apiConnected,
      disconnectedNotice,
      request,
      train: {
        trainNumber: schedule.trainNumber,
        trainName: schedule.trainName,
        originatingJourneyDate: schedule.originatingJourneyDate,
        originStation: originA,
        destinationStation: destC,
        fullRoute: schedule.stops,
        segmentRouteAtoC,
        extendedStationsBeyondC,
      },
      directAvailability,
      stage1Combinations: directConfirmedCombinations,
      stage2Combinations: [],
      bestCombination: best,
      alternativeCombinations: directConfirmedCombinations.slice(1),
      rejectedTraces,
      deterministicExplanation,
      metrics: { ...metrics, executionTimeMs: Date.now() - startedAt },
    };
  }

  deterministicExplanation.push(
    `Direct ${originA.stationCode} → ${destC.stationCode} failed confirmation for all ${request.passengerCount} passenger(s) across requested classes. Proceeding to exhaustive Stage 1 split search within ${originA.stationCode}–${destC.stationCode}.`,
  );

  // =========================================================================
  // STAGE 1B — ALL VIABLE 2-TICKET SPLITS (A→X and Y→C) INSIDE A–C
  // =========================================================================
  const stage1Combinations: TicketCombination[] = [];
  const stage1Ids = new Set<string>();
  const intermediateStops = segmentRouteAtoC.slice(1, -1); // strictly between A and C

  // Pre-evaluate first legs (A -> X) and second legs (Y -> C) inside A-C
  const firstLegConfirmed = new Map<number, AvailabilityResult[]>();
  const secondLegConfirmed = new Map<number, AvailabilityResult[]>();

  if (limits.maxTickets >= 2 && intermediateStops.length > 0) {
    for (const stopX of intermediateStops) {
      if (metrics.budgetExhausted) break;
      const confirmed = await getConfirmedResultsForLeg(originA, stopX);
      if (confirmed.length > 0) {
        firstLegConfirmed.set(stopX.sequence, confirmed);
      }
    }

    for (const stopY of intermediateStops) {
      if (metrics.budgetExhausted) break;
      const confirmed = await getConfirmedResultsForLeg(stopY, destC);
      if (confirmed.length > 0) {
        secondLegConfirmed.set(stopY.sequence, confirmed);
      }
    }

    // Combine every A->X with every Y->C
    for (const stopX of intermediateStops) {
      const leg1Options = firstLegConfirmed.get(stopX.sequence) ?? [];
      if (leg1Options.length === 0) continue;

      for (const stopY of intermediateStops) {
        const leg2Options = secondLegConfirmed.get(stopY.sequence) ?? [];
        if (leg2Options.length === 0) continue;

        metrics.stage1EvaluatedCount += 1;

        // Gap check: Y strictly after X
        if (stopY.sequence > stopX.sequence) {
          if (!limits.allowIndependentGapAuthority) {
            metrics.rejectedGapsCount += 1;
            if (rejectedTraces.length < 15) {
              rejectedTraces.push({
                segmentsLabel: `${originA.stationCode}→${stopX.stationCode} + ${stopY.stationCode}→${destC.stationCode}`,
                reason: `Rejected uncovered gap between ${stopX.stationCode} and ${stopY.stationCode} (no independent railway travel authority declared).`,
                type: 'GAP_REJECTED',
              });
            }
            continue;
          }
        }

        // Valid connection (Y === X exact, Y < X overlap, or authorized gap)
        for (const l1 of leg1Options) {
          for (const l2 of leg2Options) {
            const seg1 = buildTicketSegment(1, originA, stopX, l1, destC.sequence);
            const seg2 = buildTicketSegment(2, stopY, destC, l2, destC.sequence);
            const combo = buildCombinationObject(
              'STAGE_1_SPLIT',
              [seg1, seg2],
              stopsBySequence,
              originA,
              destC,
              limits,
            );
            if (!stage1Ids.has(combo.id)) {
              stage1Ids.add(combo.id);
              stage1Combinations.push(combo);
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // STAGE 1C — 3-TICKET SPLITS (A→X1, Y1→X2, Y2→C) IF 2-TICKET FAILED OR BUDGET REMAINS
  // =========================================================================
  const shouldRun3Ticket =
    limits.maxTickets >= 3 &&
    intermediateStops.length >= 2 &&
    !metrics.budgetExhausted &&
    (stage1Combinations.length === 0 || metrics.requestsIssued < limits.maxRequests - 4);

  if (shouldRun3Ticket) {
    // Evaluate exact middle legs X1 -> X2 for confirmed anchors (A->X1 and X2->C)
    for (let i = 0; i < intermediateStops.length - 1; i++) {
      const stopX1 = intermediateStops[i];
      const leg1Options = firstLegConfirmed.get(stopX1.sequence) ?? [];
      if (leg1Options.length === 0) continue;

      for (let j = i + 1; j < intermediateStops.length; j++) {
        if (metrics.budgetExhausted) break;
        const stopX2 = intermediateStops[j];
        const leg3Options = secondLegConfirmed.get(stopX2.sequence) ?? [];
        if (leg3Options.length === 0) continue;

        const middleConfirmed = await getConfirmedResultsForLeg(stopX1, stopX2);
        metrics.stage1EvaluatedCount += 1;

        for (const l1 of leg1Options) {
          for (const l2 of middleConfirmed) {
            for (const l3 of leg3Options) {
              const seg1 = buildTicketSegment(1, originA, stopX1, l1, destC.sequence);
              const seg2 = buildTicketSegment(2, stopX1, stopX2, l2, destC.sequence);
              const seg3 = buildTicketSegment(3, stopX2, destC, l3, destC.sequence);
              const combo = buildCombinationObject(
                'STAGE_1_SPLIT',
                [seg1, seg2, seg3],
                stopsBySequence,
                originA,
                destC,
                limits,
              );
              if (!stage1Ids.has(combo.id)) {
                stage1Ids.add(combo.id);
                stage1Combinations.push(combo);
              }
            }
          }
        }
      }
    }
  }

  if (stage1Combinations.length > 0) {
    stage1Combinations.sort((a, b) =>
      compareLogic6Combinations(a, b, request.preferredClasses, destC.sequence),
    );
    stage1Combinations.forEach((c, idx) => {
      c.rank = idx + 1;
    });

    const best = stage1Combinations[0];
    deterministicExplanation.push(
      `Stage 1 discovered ${stage1Combinations.length} valid fully confirmed combination(s) inside ${originA.stationCode}–${destC.stationCode}${metrics.rejectedGapsCount > 0 ? ` and rejected ${metrics.rejectedGapsCount} uncovered gap combination(s)` : ''}.`,
    );
    deterministicExplanation.push(
      `Top-ranked combination uses ${best.tickets.length} ticket(s) with ${best.continuity.overlapStationsTotal} overlapping station(s) (${best.continuity.overlapKmTotal} km). Ranking prioritized confirmation for all passengers, fewest tickets, and minimal overlap—cost was ignored.`,
    );
    deterministicExplanation.push(
      'Stage 2 (beyond destination C) was skipped because Stage 1 found valid confirmed coverage within A–C.',
    );

    return {
      searchId,
      timestamp,
      mode: request.mode,
      isSimulated: schedule.isSimulated,
      verifiedLive: !schedule.isSimulated && apiConnected && best.verifiedLive,
      dataSource: schedule.dataSource,
      apiConnected,
      disconnectedNotice,
      request,
      train: {
        trainNumber: schedule.trainNumber,
        trainName: schedule.trainName,
        originatingJourneyDate: schedule.originatingJourneyDate,
        originStation: originA,
        destinationStation: destC,
        fullRoute: schedule.stops,
        segmentRouteAtoC,
        extendedStationsBeyondC,
      },
      directAvailability,
      stage1Combinations,
      stage2Combinations: [],
      bestCombination: best,
      alternativeCombinations: stage1Combinations.slice(1, 10),
      rejectedTraces,
      deterministicExplanation,
      metrics: { ...metrics, executionTimeMs: Date.now() - startedAt },
    };
  }

  // =========================================================================
  // STAGE 2 — BEYOND DESTINATION C (ONLY RUNS AFTER ALL STAGE 1 OPTIONS FAIL)
  // =========================================================================
  const stage2Combinations: TicketCombination[] = [];
  const stage2Ids = new Set<string>();

  if (limits.allowStage2Extended && extendedStationsBeyondC.length > 0 && !metrics.budgetExhausted) {
    metrics.stage2Triggered = true;
    deterministicExplanation.push(
      `All Stage 1 direct and split combinations within ${originA.stationCode}–${destC.stationCode} failed confirmation. Triggering Stage 2 search across ${extendedStationsBeyondC.length} station(s) beyond ${destC.stationCode}: ${extendedStationsBeyondC.map((s) => s.stationCode).join(', ')}.`,
    );

    // 2A. Direct extended tickets A -> D (for D after C)
    for (const extStop of extendedStationsBeyondC) {
      if (metrics.budgetExhausted) break;
      const confirmedDirectExt = await getConfirmedResultsForLeg(originA, extStop);
      metrics.stage2EvaluatedCount += 1;

      for (const res of confirmedDirectExt) {
        const seg = buildTicketSegment(1, originA, extStop, res, destC.sequence);
        const combo = buildCombinationObject(
          'STAGE_2_EXTENDED',
          [seg],
          stopsBySequence,
          originA,
          destC,
          limits,
        );
        if (!stage2Ids.has(combo.id)) {
          stage2Ids.add(combo.id);
          stage2Combinations.push(combo);
        }
      }
    }

    // 2B. Split extended tickets A -> X (already cached in firstLegConfirmed!) + Y -> D
    if (limits.maxTickets >= 2 && firstLegConfirmed.size > 0 && !metrics.budgetExhausted) {
      for (const extStop of extendedStationsBeyondC) {
        if (metrics.budgetExhausted) break;

        for (const stopY of intermediateStops) {
          if (metrics.budgetExhausted) break;

          // Only check Y -> extStop if some confirmed first leg A -> X reaches at least Y
          const matchingFirstStops = intermediateStops.filter(
            (stopX) =>
              firstLegConfirmed.has(stopX.sequence) &&
              (stopY.sequence <= stopX.sequence || limits.allowIndependentGapAuthority),
          );
          if (matchingFirstStops.length === 0) continue;

          const leg2ExtConfirmed = await getConfirmedResultsForLeg(stopY, extStop);
          metrics.stage2EvaluatedCount += 1;
          if (leg2ExtConfirmed.length === 0) continue;

          for (const stopX of matchingFirstStops) {
            const leg1Options = firstLegConfirmed.get(stopX.sequence) ?? [];
            for (const l1 of leg1Options) {
              for (const l2 of leg2ExtConfirmed) {
                const seg1 = buildTicketSegment(1, originA, stopX, l1, destC.sequence);
                const seg2 = buildTicketSegment(2, stopY, extStop, l2, destC.sequence);
                const combo = buildCombinationObject(
                  'STAGE_2_EXTENDED',
                  [seg1, seg2],
                  stopsBySequence,
                  originA,
                  destC,
                  limits,
                );
                if (!stage2Ids.has(combo.id)) {
                  stage2Ids.add(combo.id);
                  stage2Combinations.push(combo);
                }
              }
            }
          }
        }
      }
    }
  } else if (!limits.allowStage2Extended) {
    deterministicExplanation.push(
      'Stage 1 produced no confirmed options, and Stage 2 beyond destination C is disabled in search settings.',
    );
  } else if (extendedStationsBeyondC.length === 0) {
    deterministicExplanation.push(
      `Stage 1 produced no confirmed options, and ${destC.stationCode} is the final terminus of train ${schedule.trainNumber} (no stations exist beyond C for Stage 2).`,
    );
  }

  stage2Combinations.sort((a, b) =>
    compareLogic6Combinations(a, b, request.preferredClasses, destC.sequence),
  );
  stage2Combinations.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  const best = stage2Combinations[0] ?? null;
  if (best) {
    deterministicExplanation.push(
      `Stage 2 identified ${stage2Combinations.length} extended-destination confirmed option(s) beyond ${destC.stationCode}. Best option terminates at ${best.extendedBeyondStationCode} (${best.tickets.length} ticket(s)). Review the legal coverage notice carefully before booking.`,
    );
  } else {
    deterministicExplanation.push(
      `No fully confirmed ticket combination was found for all ${request.passengerCount} passenger(s) on train ${schedule.trainNumber} within the configured request limit (${limits.maxRequests} queries).`,
    );
  }

  return {
    searchId,
    timestamp,
    mode: request.mode,
    isSimulated: schedule.isSimulated,
    verifiedLive: best ? !schedule.isSimulated && apiConnected && best.verifiedLive : false,
    dataSource: schedule.dataSource,
    apiConnected,
    disconnectedNotice,
    request,
    train: {
      trainNumber: schedule.trainNumber,
      trainName: schedule.trainName,
      originatingJourneyDate: schedule.originatingJourneyDate,
      originStation: originA,
      destinationStation: destC,
      fullRoute: schedule.stops,
      segmentRouteAtoC,
      extendedStationsBeyondC,
    },
    directAvailability,
    stage1Combinations: [],
    stage2Combinations,
    bestCombination: best,
    alternativeCombinations: stage2Combinations.slice(1, 10),
    rejectedTraces,
    deterministicExplanation,
    metrics: { ...metrics, executionTimeMs: Date.now() - startedAt },
  };
}
