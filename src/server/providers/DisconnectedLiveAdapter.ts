import type {
  AvailabilityQuery,
  AvailabilityResult,
  TrainSchedule,
} from '../../types/railway';
import type {
  IRailwayProviderAdapter,
  ProviderMetadata,
  ProviderTestResult,
} from './RailwayApiAdapter';

export const LIVE_DISCONNECTED_MESSAGE =
  'Live railway availability is not connected. No real ticket availability has been verified.';

/**
 * Default live provider adapter when RAILWAY_API_BASE_URL or RAILWAY_API_KEY
 * are not configured in server environment variables.
 * Never fabricates live schedules, station codes, availability, or fares.
 */
export class DisconnectedLiveAdapter implements IRailwayProviderAdapter {
  private readonly providerName: string;
  private readonly baseUrlConfigured: boolean;
  private readonly apiKeyConfigured: boolean;

  constructor(options?: {
    providerName?: string;
    baseUrlConfigured?: boolean;
    apiKeyConfigured?: boolean;
  }) {
    this.providerName =
      options?.providerName?.trim() || 'Authorized Railway Provider (Not Configured)';
    this.baseUrlConfigured = Boolean(options?.baseUrlConfigured);
    this.apiKeyConfigured = Boolean(options?.apiKeyConfigured);
  }

  getMetadata(): ProviderMetadata {
    return {
      providerName: this.providerName,
      adapterType: 'DISCONNECTED',
      isConnected: false,
      isSimulated: false,
      baseUrlConfigured: this.baseUrlConfigured,
      apiKeyConfigured: this.apiKeyConfigured,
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
    const missingVars: string[] = [];
    if (!this.baseUrlConfigured) missingVars.push('RAILWAY_API_BASE_URL');
    if (!this.apiKeyConfigured) missingVars.push('RAILWAY_API_KEY');

    const detail =
      missingVars.length > 0
        ? `Missing server environment variable(s): ${missingVars.join(', ')}.`
        : 'Live railway provider is currently disabled.';

    return {
      ok: false,
      statusLabel: 'NOT CONNECTED',
      message: `${LIVE_DISCONNECTED_MESSAGE} ${detail}`,
      latencyMs: 0,
      testedAt: new Date().toISOString(),
    };
  }

  async getTrainSchedule(
    _trainNumber: string,
    _originatingJourneyDate: string,
    _timeoutMs: number,
  ): Promise<TrainSchedule> {
    throw new Error(LIVE_DISCONNECTED_MESSAGE);
  }

  async getSeatAvailability(
    query: AvailabilityQuery,
    _timeoutMs: number,
  ): Promise<AvailabilityResult> {
    return {
      query,
      status: 'API ERROR',
      rawStatusText: 'API NOT CONNECTED',
      confirmedSeatsAvailable: 0,
      allPassengersConfirmed: false,
      passengerBreakdown: Array.from({ length: query.passengerCount }, (_, idx) => ({
        passengerIndex: idx + 1,
        status: 'API ERROR',
        detail: 'Live API disconnected',
      })),
      farePerPassengerInr: null,
      totalFareInr: null,
      isSimulated: false,
      verifiedLive: false,
      dataSource: 'LIVE_DISCONNECTED',
      checkedAt: new Date().toISOString(),
      errorMessage: LIVE_DISCONNECTED_MESSAGE,
    };
  }
}
