import { resolveScheduleStops } from '../../lib/dateRollover';
import type {
  AvailabilityQuery,
  AvailabilityResult,
  AvailabilityStatus,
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

const PRIVATE_OR_LOOPBACK_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^169\.254\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /\.local$/i,
  /\.internal$/i,
];

/**
 * Validates outbound provider URL to prevent SSRF against loopback,
 * link-local metadata services, or private network ranges.
 */
export function validateProviderBaseUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('RAILWAY_API_BASE_URL is not a valid URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('RAILWAY_API_BASE_URL must use https:// or http:// protocol.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  for (const pattern of PRIVATE_OR_LOOPBACK_HOST_PATTERNS) {
    if (pattern.test(hostname)) {
      throw new Error('RAILWAY_API_BASE_URL cannot target loopback, link-local, or private network hosts.');
    }
  }

  return parsed;
}

/**
 * Strictly maps provider status codes into the deterministic Logic 6.0 status set.
 * Never classifies WL, RAC, REGRET, or uncertain statuses as CONFIRMED.
 */
export function normalizeExternalAvailabilityStatus(
  rawStatus: string,
  availableSeats: number,
  passengerCount: number,
): AvailabilityStatus {
  const upper = rawStatus.trim().toUpperCase();
  if (
    (upper.includes('AVAILABLE') || upper === 'CNF' || upper === 'CONFIRMED') &&
    !upper.includes('NOT AVAILABLE') &&
    !upper.includes('WL') &&
    !upper.includes('RAC') &&
    !upper.includes('REGRET') &&
    availableSeats >= passengerCount
  ) {
    return 'CONFIRMED';
  }
  if (upper.includes('RAC')) {
    return 'RAC';
  }
  if (upper.includes('WL') || upper.includes('WAIT')) {
    return 'WAITLIST';
  }
  if (
    upper.includes('REGRET') ||
    upper.includes('NOT AVAILABLE') ||
    upper.includes('TRAIN CANCELLED') ||
    upper.includes('DEPARTED') ||
    availableSeats === 0
  ) {
    return 'UNAVAILABLE';
  }
  return 'API ERROR';
}

/**
 * Provider-independent HTTP adapter template for authorized Indian Railways APIs.
 * Reads credentials strictly from server-side environment variables and never exposes secrets.
 */
export class HttpRailwayAdapter implements IRailwayProviderAdapter {
  private readonly baseUrl: URL;
  private readonly apiKey: string;
  private readonly providerName: string;

  constructor(config: {
    baseUrl: string;
    apiKey: string;
    providerName?: string;
  }) {
    this.baseUrl = validateProviderBaseUrl(config.baseUrl.trim());
    this.apiKey = config.apiKey.trim();
    this.providerName =
      config.providerName?.trim() || 'Authorized Railway HTTP Provider';
  }

  getMetadata(): ProviderMetadata {
    return {
      providerName: this.providerName,
      adapterType: 'HTTP_EXTERNAL',
      isConnected: true,
      isSimulated: false,
      baseUrlConfigured: true,
      apiKeyConfigured: this.apiKey.length > 0,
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

  private async fetchJson<T>(
    endpointPath: string,
    options: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs: number },
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);

    try {
      const targetUrl = new URL(endpointPath, this.baseUrl);
      const response = await fetch(targetUrl.toString(), {
        method: options.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-API-Key': this.apiKey,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Upstream railway provider responded with HTTP ${response.status}.`);
      }

      return (await response.json()) as T;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Upstream railway provider request timed out after ${options.timeoutMs}ms.`);
      }
      throw new Error(
        err instanceof Error
          ? err.message
          : 'Upstream railway provider request failed.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async testConnection(timeoutMs: number): Promise<ProviderTestResult> {
    const started = Date.now();
    try {
      await this.fetchJson<Record<string, unknown>>('/health', {
        method: 'GET',
        timeoutMs,
      });
      return {
        ok: true,
        statusLabel: 'CONNECTED',
        message: `Connected to ${this.providerName}. Live schedule and availability queries enabled.`,
        latencyMs: Date.now() - started,
        testedAt: new Date().toISOString(),
      };
    } catch (err: unknown) {
      return {
        ok: false,
        statusLabel: 'ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to reach configured railway API provider.',
        latencyMs: Date.now() - started,
        testedAt: new Date().toISOString(),
      };
    }
  }

  async getTrainSchedule(
    trainNumber: string,
    originatingJourneyDate: string,
    timeoutMs: number,
  ): Promise<TrainSchedule> {
    interface ExternalSchedulePayload {
      trainNumber: string;
      trainName: string;
      availableClasses?: TravelClass[];
      availableQuotas?: QuotaCode[];
      stops: RawStationStop[];
    }

    const encodedTrain = encodeURIComponent(trainNumber);
    const encodedDate = encodeURIComponent(originatingJourneyDate);
    const data = await this.fetchJson<ExternalSchedulePayload>(
      `/trains/${encodedTrain}/schedule?journeyDate=${encodedDate}`,
      { method: 'GET', timeoutMs },
    );

    if (!Array.isArray(data.stops) || data.stops.length < 2) {
      throw new Error('Upstream provider returned an incomplete train route.');
    }

    const resolvedStops = resolveScheduleStops(originatingJourneyDate, data.stops);
    return {
      trainNumber: data.trainNumber || trainNumber,
      trainName: data.trainName || `Train ${trainNumber}`,
      originatingJourneyDate,
      sourceStationCode: resolvedStops[0].stationCode,
      sourceStationName: resolvedStops[0].stationName,
      terminalStationCode: resolvedStops[resolvedStops.length - 1].stationCode,
      terminalStationName: resolvedStops[resolvedStops.length - 1].stationName,
      availableClasses: data.availableClasses ?? ['SL', '3A', '2A', '1A'],
      availableQuotas: data.availableQuotas ?? ['GN', 'TQ', 'LD', 'SS'],
      stops: resolvedStops,
      isSimulated: false,
      dataSource: this.providerName,
    };
  }

  async getSeatAvailability(
    query: AvailabilityQuery,
    timeoutMs: number,
  ): Promise<AvailabilityResult> {
    interface ExternalAvailabilityPayload {
      statusText: string;
      confirmedSeatsAvailable?: number;
      farePerPassengerInr?: number | null;
    }

    try {
      const payload = await this.fetchJson<ExternalAvailabilityPayload>(
        '/availability',
        {
          method: 'POST',
          timeoutMs,
          body: {
            trainNumber: query.trainNumber,
            fromStation: query.fromStation,
            toStation: query.toStation,
            originatingJourneyDate: query.originatingJourneyDate,
            boardingDate: query.boardingDate,
            travelClass: query.travelClass,
            quota: query.quota,
            passengerCount: query.passengerCount,
          },
        },
      );

      const confirmedSeats = Math.max(0, Number(payload.confirmedSeatsAvailable ?? 0));
      const status = normalizeExternalAvailabilityStatus(
        String(payload.statusText ?? ''),
        confirmedSeats,
        query.passengerCount,
      );
      const allPassengersConfirmed =
        status === 'CONFIRMED' && confirmedSeats >= query.passengerCount;

      const passengerBreakdown: PassengerAllocation[] = Array.from(
        { length: query.passengerCount },
        (_, idx) => ({
          passengerIndex: idx + 1,
          status: allPassengersConfirmed
            ? 'CONFIRMED'
            : idx < confirmedSeats
              ? 'CONFIRMED'
              : status,
          detail: allPassengersConfirmed
            ? `Confirmed (${query.travelClass} · ${query.quota})`
            : payload.statusText || status,
        }),
      );

      const farePerPax =
        typeof payload.farePerPassengerInr === 'number'
          ? payload.farePerPassengerInr
          : null;

      return {
        query,
        status,
        rawStatusText: payload.statusText || status,
        confirmedSeatsAvailable: confirmedSeats,
        allPassengersConfirmed,
        passengerBreakdown,
        farePerPassengerInr: farePerPax,
        totalFareInr:
          farePerPax !== null ? farePerPax * query.passengerCount : null,
        isSimulated: false,
        verifiedLive: true,
        dataSource: this.providerName,
        checkedAt: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Live availability query failed.';
      return {
        query,
        status: 'API ERROR',
        rawStatusText: 'API ERROR',
        confirmedSeatsAvailable: 0,
        allPassengersConfirmed: false,
        passengerBreakdown: Array.from(
          { length: query.passengerCount },
          (_, idx) => ({
            passengerIndex: idx + 1,
            status: 'API ERROR',
            detail: 'Provider error',
          }),
        ),
        farePerPassengerInr: null,
        totalFareInr: null,
        isSimulated: false,
        verifiedLive: false,
        dataSource: this.providerName,
        checkedAt: new Date().toISOString(),
        errorMessage,
      };
    }
  }
}
