import { resolveScheduleStops } from '../../lib/dateRollover';
import type {
  AvailabilityQuery,
  AvailabilityResult,
  AvailabilityStatus,
  DemoTrainPreset,
  PassengerAllocation,
  QuotaCode,
  RawStationStop,
  TrainSchedule,
  TravelClass,
} from '../../types/railway';
import type {
  IRailwayProviderAdapter,
  ProviderMetadata,
  ProviderTestResult,
} from './RailwayApiAdapter';

interface SimulatedSegmentRecord {
  status: AvailabilityStatus;
  rawStatusText: string;
  confirmedSeats: number;
  farePerPassengerInr: number | null;
}

interface SimulatedTrainDefinition {
  trainNumber: string;
  trainName: string;
  scenarioTitle: string;
  scenarioDescription: string;
  recommendedDate: string;
  recommendedOrigin: string;
  recommendedDestination: string;
  recommendedPassengers: number;
  recommendedClasses: TravelClass[];
  recommendedQuota: QuotaCode;
  availableClasses: TravelClass[];
  availableQuotas: QuotaCode[];
  stops: RawStationStop[];
  /** Key format: `${FROM}-${TO}-${CLASS}` */
  availabilityMatrix: Record<string, SimulatedSegmentRecord>;
}

const SIMULATED_TRAINS: Record<string, SimulatedTrainDefinition> = {
  '99001': {
    trainNumber: '99001',
    trainName: 'SimuRail Horizon Express (SIMULATED)',
    scenarioTitle: 'Stage 1 Exact Split vs. Overlap + Year-End Overnight Rollover',
    scenarioDescription:
      'Direct SMA–SMF is Waitlisted/RAC. Stage 1 discovers an exact connection (SMA→SMD + SMD→SMF) and a cheaper overlapping connection (SMA→SME + SMD→SMF), demonstrating Logic 6.0 ranking where zero overlap beats lower fare, across a Dec 31 → Jan 1 overnight run.',
    recommendedDate: '2026-12-31',
    recommendedOrigin: 'SMA',
    recommendedDestination: 'SMF',
    recommendedPassengers: 3,
    recommendedClasses: ['3A', 'SL', '2A'],
    recommendedQuota: 'GN',
    availableClasses: ['SL', '3A', '3E', '2A', '1A'],
    availableQuotas: ['GN', 'TQ', 'PT', 'LD', 'SS'],
    stops: [
      {
        sequence: 1,
        stationCode: 'SMA',
        stationName: 'SimStation Alpha Jn (Fictional)',
        distanceKm: 0,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: null,
        departureTime: '21:00',
        haltMinutes: 0,
        platform: '1',
      },
      {
        sequence: 2,
        stationCode: 'SMB',
        stationName: 'SimStation Beta Central (Fictional)',
        distanceKm: 138,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: '23:10',
        departureTime: '23:20',
        haltMinutes: 10,
        platform: '3',
      },
      {
        sequence: 3,
        stationCode: 'SMC',
        stationName: 'SimStation Crest Crossing (Fictional)',
        distanceKm: 264,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '00:55',
        departureTime: '01:05',
        haltMinutes: 10,
        platform: '2',
      },
      {
        sequence: 4,
        stationCode: 'SMD',
        stationName: 'SimStation Delta Hub (Fictional)',
        distanceKm: 448,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '03:40',
        departureTime: '03:50',
        haltMinutes: 10,
        platform: '4',
      },
      {
        sequence: 5,
        stationCode: 'SME',
        stationName: 'SimStation Echo Park (Fictional)',
        distanceKm: 612,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '06:15',
        departureTime: '06:25',
        haltMinutes: 10,
        platform: '1',
      },
      {
        sequence: 6,
        stationCode: 'SMF',
        stationName: 'SimStation Frontier (Fictional)',
        distanceKm: 765,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '08:30',
        departureTime: '08:40',
        haltMinutes: 10,
        platform: '2',
      },
      {
        sequence: 7,
        stationCode: 'SMG',
        stationName: 'SimStation Gateway (Fictional)',
        distanceKm: 910,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '10:25',
        departureTime: '10:35',
        haltMinutes: 10,
        platform: '5',
      },
      {
        sequence: 8,
        stationCode: 'SMH',
        stationName: 'SimStation Harbor Terminus (Fictional)',
        distanceKm: 1042,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '12:15',
        departureTime: null,
        haltMinutes: 0,
        platform: '1',
      },
    ],
    availabilityMatrix: {
      // Direct A->C fails (WL/RAC)
      'SMA-SMF-3A': { status: 'WAITLIST', rawStatusText: 'GNWL 14/WL 9 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1180 },
      'SMA-SMF-SL': { status: 'RAC', rawStatusText: 'RAC 8 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 445 },
      'SMA-SMF-2A': { status: 'WAITLIST', rawStatusText: 'GNWL 4/WL 3 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1690 },

      // Exact connection 2-ticket split in 3A (0 overlap, deliberately higher fare to demonstrate cost-irrelevant ranking)
      'SMA-SMD-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 5 (SIMULATED)', confirmedSeats: 5, farePerPassengerInr: 920 },
      'SMD-SMF-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 6 (SIMULATED)', confirmedSeats: 6, farePerPassengerInr: 890 },

      // Overlapping 2-ticket split in SL (1 station overlap SMD->SME, cheaper fare)
      'SMA-SME-SL': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 7 (SIMULATED)', confirmedSeats: 7, farePerPassengerInr: 360 },
      'SMD-SMF-SL': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 5 (SIMULATED)', confirmedSeats: 5, farePerPassengerInr: 255 },

      // Overlapping 2-ticket split with class change (3A + SL)
      'SMA-SME-3A': { status: 'WAITLIST', rawStatusText: 'PQWL 6 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1020 },

      // 3-ticket exact split in 2A (alternative ranked below 2-ticket options)
      'SMA-SMC-2A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 4 (SIMULATED)', confirmedSeats: 4, farePerPassengerInr: 790 },
      'SMC-SME-2A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 4 (SIMULATED)', confirmedSeats: 4, farePerPassengerInr: 910 },
      'SME-SMF-2A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 6 (SIMULATED)', confirmedSeats: 6, farePerPassengerInr: 680 },

      // Confirmed sub-segments that form a GAP if combined (SMA->SMB + SMD->SMF leaves SMB->SMD uncovered)
      'SMA-SMB-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 9 (SIMULATED)', confirmedSeats: 9, farePerPassengerInr: 550 },
      'SMB-SMF-3A': { status: 'WAITLIST', rawStatusText: 'RLWL 11 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1090 },
      'SMA-SMC-3A': { status: 'WAITLIST', rawStatusText: 'PQWL 5 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 640 },
      'SMC-SMF-3A': { status: 'RAC', rawStatusText: 'RAC 4 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 960 },
      'SMA-SMD-SL': { status: 'WAITLIST', rawStatusText: 'PQWL 18 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 310 },
      'SMA-SMB-SL': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 12 (SIMULATED)', confirmedSeats: 12, farePerPassengerInr: 185 },
      'SMB-SMF-SL': { status: 'WAITLIST', rawStatusText: 'RLWL 19 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 390 },
      'SME-SMF-SL': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 8 (SIMULATED)', confirmedSeats: 8, farePerPassengerInr: 195 },
    },
  },
  '99002': {
    trainNumber: '99002',
    trainName: 'DemoTrack Overnight Mail (SIMULATED)',
    scenarioTitle: 'Stage 2 Beyond Destination C Fallback + Month-End Rollover',
    scenarioDescription:
      'Direct DTA–DTD and all Stage 1 internal splits fail confirmation. Logic 6.0 triggers Stage 2 beyond destination DTD (checking DTE/DTF/DTG) and attaches mandatory legal coverage warnings across a Jan 31 → Feb 1 midnight transition.',
    recommendedDate: '2027-01-31',
    recommendedOrigin: 'DTA',
    recommendedDestination: 'DTD',
    recommendedPassengers: 2,
    recommendedClasses: ['3A', '2A'],
    recommendedQuota: 'GN',
    availableClasses: ['SL', '3A', '2A', '1A'],
    availableQuotas: ['GN', 'TQ', 'LD', 'SS'],
    stops: [
      {
        sequence: 1,
        stationCode: 'DTA',
        stationName: 'DemoTrack Origin North (Fictional)',
        distanceKm: 0,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: null,
        departureTime: '20:30',
        haltMinutes: 0,
        platform: '2',
      },
      {
        sequence: 2,
        stationCode: 'DTB',
        stationName: 'DemoTrack Midnight Halt (Fictional)',
        distanceKm: 192,
        arrivalDayOffset: 0,
        departureDayOffset: 1,
        arrivalTime: '23:50',
        departureTime: '00:05',
        haltMinutes: 15,
        platform: '1',
      },
      {
        sequence: 3,
        stationCode: 'DTC',
        stationName: 'DemoTrack Junction East (Fictional)',
        distanceKm: 365,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '02:45',
        departureTime: '02:55',
        haltMinutes: 10,
        platform: '4',
      },
      {
        sequence: 4,
        stationCode: 'DTD',
        stationName: 'DemoTrack City C (Fictional)',
        distanceKm: 540,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '05:30',
        departureTime: '05:40',
        haltMinutes: 10,
        platform: '3',
      },
      {
        sequence: 5,
        stationCode: 'DTE',
        stationName: 'DemoTrack Extended D (Fictional)',
        distanceKm: 695,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '07:45',
        departureTime: '07:55',
        haltMinutes: 10,
        platform: '2',
      },
      {
        sequence: 6,
        stationCode: 'DTF',
        stationName: 'DemoTrack Extended E (Fictional)',
        distanceKm: 842,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '09:50',
        departureTime: '10:00',
        haltMinutes: 10,
        platform: '1',
      },
      {
        sequence: 7,
        stationCode: 'DTG',
        stationName: 'DemoTrack Terminus F (Fictional)',
        distanceKm: 980,
        arrivalDayOffset: 1,
        departureDayOffset: 1,
        arrivalTime: '11:55',
        departureTime: null,
        haltMinutes: 0,
        platform: '6',
      },
    ],
    availabilityMatrix: {
      // Stage 1 direct and ALL internal segments fail confirmation for 2 passengers
      'DTA-DTD-3A': { status: 'WAITLIST', rawStatusText: 'PQWL 19/WL 14 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 960 },
      'DTA-DTD-2A': { status: 'UNAVAILABLE', rawStatusText: 'REGRET (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1410 },
      'DTA-DTB-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 4 (SIMULATED)', confirmedSeats: 4, farePerPassengerInr: 550 },
      'DTB-DTD-3A': { status: 'WAITLIST', rawStatusText: 'RLWL 7 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 720 },
      'DTA-DTC-3A': { status: 'RAC', rawStatusText: 'RAC 3 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 780 },
      'DTC-DTD-3A': { status: 'WAITLIST', rawStatusText: 'RLWL 9 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 550 },
      'DTB-DTC-3A': { status: 'WAITLIST', rawStatusText: 'RLWL 5 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 550 },
      'DTA-DTB-2A': { status: 'WAITLIST', rawStatusText: 'PQWL 4 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 790 },
      'DTB-DTD-2A': { status: 'WAITLIST', rawStatusText: 'RLWL 6 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1040 },
      'DTA-DTC-2A': { status: 'WAITLIST', rawStatusText: 'PQWL 5 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1120 },
      'DTC-DTD-2A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 1 (SIMULATED)', confirmedSeats: 1, farePerPassengerInr: 790 }, // Only 1 seat -> fails for 2 passengers!

      // Stage 2 beyond C (DTD -> DTE / DTF / DTG)
      'DTA-DTE-3A': { status: 'WAITLIST', rawStatusText: 'GNWL 6 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 1140 },
      'DTA-DTF-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 4 (SIMULATED)', confirmedSeats: 4, farePerPassengerInr: 1295 },
      'DTA-DTG-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 9 (SIMULATED)', confirmedSeats: 9, farePerPassengerInr: 1450 },
      'DTB-DTG-3A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 6 (SIMULATED)', confirmedSeats: 6, farePerPassengerInr: 1210 },
      'DTA-DTG-2A': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 3 (SIMULATED)', confirmedSeats: 3, farePerPassengerInr: 2090 },
    },
  },
  '99003': {
    trainNumber: '99003',
    trainName: 'Fictional Coastal Shuttle (SIMULATED)',
    scenarioTitle: 'Direct A–C Confirmed (Immediate Stage 1 Direct Win)',
    scenarioDescription:
      'Direct CSA–CSD availability is confirmed for all passengers in CC and EC. Logic 6.0 returns the direct ticket immediately without running Stage 1 splits or Stage 2 extended checks.',
    recommendedDate: '2026-12-18',
    recommendedOrigin: 'CSA',
    recommendedDestination: 'CSD',
    recommendedPassengers: 2,
    recommendedClasses: ['CC', 'EC', '2S'],
    recommendedQuota: 'GN',
    availableClasses: ['2S', 'CC', 'EC'],
    availableQuotas: ['GN', 'TQ', 'LD', 'SS'],
    stops: [
      {
        sequence: 1,
        stationCode: 'CSA',
        stationName: 'Coastal Sim Terminal A (Fictional)',
        distanceKm: 0,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: null,
        departureTime: '06:15',
        haltMinutes: 0,
        platform: '1',
      },
      {
        sequence: 2,
        stationCode: 'CSB',
        stationName: 'Coastal Sim Bay B (Fictional)',
        distanceKm: 115,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: '07:55',
        departureTime: '08:00',
        haltMinutes: 5,
        platform: '2',
      },
      {
        sequence: 3,
        stationCode: 'CSC',
        stationName: 'Coastal Sim Port C (Fictional)',
        distanceKm: 240,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: '09:50',
        departureTime: '09:55',
        haltMinutes: 5,
        platform: '1',
      },
      {
        sequence: 4,
        stationCode: 'CSD',
        stationName: 'Coastal Sim Metro D (Fictional)',
        distanceKm: 372,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: '11:45',
        departureTime: '11:50',
        haltMinutes: 5,
        platform: '3',
      },
      {
        sequence: 5,
        stationCode: 'CSE',
        stationName: 'Coastal Sim End E (Fictional)',
        distanceKm: 488,
        arrivalDayOffset: 0,
        departureDayOffset: 0,
        arrivalTime: '13:35',
        departureTime: null,
        haltMinutes: 0,
        platform: '2',
      },
    ],
    availabilityMatrix: {
      'CSA-CSD-CC': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 18 (SIMULATED)', confirmedSeats: 18, farePerPassengerInr: 685 },
      'CSA-CSD-EC': { status: 'CONFIRMED', rawStatusText: 'AVAILABLE 4 (SIMULATED)', confirmedSeats: 4, farePerPassengerInr: 1320 },
      'CSA-CSD-2S': { status: 'WAITLIST', rawStatusText: 'GNWL 9 (SIMULATED)', confirmedSeats: 0, farePerPassengerInr: 210 },
    },
  },
};

export function getDemoTrainPresets(): DemoTrainPreset[] {
  return Object.values(SIMULATED_TRAINS).map((def) => ({
    trainNumber: def.trainNumber,
    trainName: def.trainName,
    scenarioTitle: def.scenarioTitle,
    scenarioDescription: def.scenarioDescription,
    recommendedDate: def.recommendedDate,
    originStation: def.recommendedOrigin,
    destinationStation: def.recommendedDestination,
    passengerCount: def.recommendedPassengers,
    preferredClasses: def.recommendedClasses,
    quota: def.recommendedQuota,
  }));
}

/**
 * Clearly labelled Demo Mode provider using obviously fictional trains and stations.
 * Strictly isolated from live data; every response sets `isSimulated: true` and `verifiedLive: false`.
 */
export class SimulatedDemoAdapter implements IRailwayProviderAdapter {
  getMetadata(): ProviderMetadata {
    return {
      providerName: 'SIMULATED DEMO PROVIDER (Fictional Data Only)',
      adapterType: 'SIMULATED_DEMO',
      isConnected: false,
      isSimulated: true,
      baseUrlConfigured: false,
      apiKeyConfigured: false,
      supportedFeatures: {
        trainSchedule: true,
        stationList: true,
        stationCodes: true,
        seatAvailability: true,
        fare: true,
        quota: true,
        travelClass: true,
        journeyDate: true,
      },
    };
  }

  async testConnection(_timeoutMs: number): Promise<ProviderTestResult> {
    return {
      ok: true,
      statusLabel: 'NOT CONNECTED',
      message:
        'Demo Mode simulator is active for offline algorithm testing. Live railway API remains NOT CONNECTED.',
      latencyMs: 1,
      testedAt: new Date().toISOString(),
    };
  }

  async getTrainSchedule(
    trainNumber: string,
    originatingJourneyDate: string,
    _timeoutMs: number,
  ): Promise<TrainSchedule> {
    const def = SIMULATED_TRAINS[trainNumber.trim()];
    if (!def) {
      throw new Error(
        `Demo train "${trainNumber}" not found in SIMULATED catalog. Available fictional demo trains: ${Object.keys(SIMULATED_TRAINS).join(', ')}.`,
      );
    }

    const stops = resolveScheduleStops(originatingJourneyDate, def.stops);

    return {
      trainNumber: def.trainNumber,
      trainName: def.trainName,
      originatingJourneyDate,
      sourceStationCode: stops[0].stationCode,
      sourceStationName: stops[0].stationName,
      terminalStationCode: stops[stops.length - 1].stationCode,
      terminalStationName: stops[stops.length - 1].stationName,
      availableClasses: def.availableClasses,
      availableQuotas: def.availableQuotas,
      stops,
      isSimulated: true,
      dataSource: 'SIMULATED_DEMO_PROVIDER (NOT LIVE)',
      disclaimer:
        'SIMULATED DEMO DATA — Obviously fictional train, stations, availability, and fares for testing Logic 6.0.',
    };
  }

  async getSeatAvailability(
    query: AvailabilityQuery,
    _timeoutMs: number,
  ): Promise<AvailabilityResult> {
    const def = SIMULATED_TRAINS[query.trainNumber.trim()];
    if (!def) {
      return {
        query,
        status: 'UNAVAILABLE',
        rawStatusText: 'UNKNOWN DEMO TRAIN (SIMULATED)',
        confirmedSeatsAvailable: 0,
        allPassengersConfirmed: false,
        passengerBreakdown: Array.from({ length: query.passengerCount }, (_, idx) => ({
          passengerIndex: idx + 1,
          status: 'UNAVAILABLE',
          detail: 'Not in fictional demo catalog',
        })),
        farePerPassengerInr: null,
        totalFareInr: null,
        isSimulated: true,
        verifiedLive: false,
        dataSource: 'SIMULATED_DEMO_PROVIDER (NOT LIVE)',
        checkedAt: new Date().toISOString(),
      };
    }

    if (!def.availableClasses.includes(query.travelClass)) {
      return {
        query,
        status: 'UNAVAILABLE',
        rawStatusText: `CLASS ${query.travelClass} NOT ON TRAIN (SIMULATED)`,
        confirmedSeatsAvailable: 0,
        allPassengersConfirmed: false,
        passengerBreakdown: Array.from({ length: query.passengerCount }, (_, idx) => ({
          passengerIndex: idx + 1,
          status: 'UNAVAILABLE',
          detail: `Class ${query.travelClass} unavailable`,
        })),
        farePerPassengerInr: null,
        totalFareInr: null,
        isSimulated: true,
        verifiedLive: false,
        dataSource: 'SIMULATED_DEMO_PROVIDER (NOT LIVE)',
        checkedAt: new Date().toISOString(),
      };
    }

    const key = `${query.fromStation.toUpperCase()}-${query.toStation.toUpperCase()}-${query.travelClass}`;
    const record = def.availabilityMatrix[key] ?? {
      status: 'WAITLIST' as AvailabilityStatus,
      rawStatusText: 'PQWL 12 (SIMULATED)',
      confirmedSeats: 0,
      farePerPassengerInr: 490,
    };

    // Quota modifier for realistic deterministic testing (e.g. Tatkal surcharge on fare only)
    const quotaFareMultiplier =
      query.quota === 'TQ' ? 1.3 : query.quota === 'PT' ? 1.55 : 1.0;

    // Strict check: only CONFIRMED if confirmedSeats >= requested passengerCount
    const allPassengersConfirmed =
      record.status === 'CONFIRMED' && record.confirmedSeats >= query.passengerCount;

    const effectiveStatus: AvailabilityStatus = allPassengersConfirmed
      ? 'CONFIRMED'
      : record.status === 'CONFIRMED'
        ? 'WAITLIST' // Partial confirmation (e.g., 1 seat for 2 pax) is NEVER treated as fully confirmed
        : record.status;

    const passengerBreakdown: PassengerAllocation[] = Array.from(
      { length: query.passengerCount },
      (_, idx) => {
        if (allPassengersConfirmed) {
          return {
            passengerIndex: idx + 1,
            status: 'CONFIRMED',
            detail: `Simulated Seat #${idx + 1} (${query.travelClass} · ${query.quota})`,
          };
        }
        if (record.status === 'CONFIRMED' && idx < record.confirmedSeats) {
          return {
            passengerIndex: idx + 1,
            status: 'CONFIRMED',
            detail: `Partial Simulated Seat #${idx + 1}`,
          };
        }
        return {
          passengerIndex: idx + 1,
          status: effectiveStatus,
          detail: record.rawStatusText,
        };
      },
    );

    const farePerPassengerInr =
      record.farePerPassengerInr !== null
        ? Math.round(record.farePerPassengerInr * quotaFareMultiplier)
        : null;

    return {
      query,
      status: effectiveStatus,
      rawStatusText:
        record.status === 'CONFIRMED' && !allPassengersConfirmed
          ? `ONLY ${record.confirmedSeats} CONFIRMED / ${query.passengerCount} REQ (SIMULATED)`
          : record.rawStatusText,
      confirmedSeatsAvailable: record.confirmedSeats,
      allPassengersConfirmed,
      passengerBreakdown,
      farePerPassengerInr,
      totalFareInr:
        farePerPassengerInr !== null
          ? farePerPassengerInr * query.passengerCount
          : null,
      isSimulated: true,
      verifiedLive: false,
      dataSource: 'SIMULATED_DEMO_PROVIDER (NOT LIVE)',
      checkedAt: new Date().toISOString(),
    };
  }
}
