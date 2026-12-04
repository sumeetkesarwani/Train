import type {
  AvailabilityQuery,
  AvailabilityResult,
  TrainSchedule,
} from '../../types/railway';

export interface ProviderTestResult {
  ok: boolean;
  statusLabel: 'NOT CONNECTED' | 'CONNECTED' | 'ERROR';
  message: string;
  latencyMs: number;
  testedAt: string;
}

export interface ProviderMetadata {
  providerName: string;
  adapterType: 'DISCONNECTED' | 'HTTP_EXTERNAL' | 'SIMULATED_DEMO';
  isConnected: boolean;
  isSimulated: boolean;
  baseUrlConfigured: boolean;
  apiKeyConfigured: boolean;
  supportedFeatures: {
    trainSchedule: boolean;
    stationList: boolean;
    stationCodes: boolean;
    seatAvailability: boolean;
    fare: boolean;
    quota: boolean;
    travelClass: boolean;
    journeyDate: boolean;
  };
}

/**
 * Provider-independent railway API adapter contract.
 * Any authorized railway data provider can be integrated by implementing
 * this interface without modifying the Logic 6.0 search engine or UI.
 */
export interface IRailwayProviderAdapter {
  getMetadata(): ProviderMetadata;

  testConnection(timeoutMs: number): Promise<ProviderTestResult>;

  getTrainSchedule(
    trainNumber: string,
    originatingJourneyDate: string,
    timeoutMs: number,
  ): Promise<TrainSchedule>;

  getSeatAvailability(
    query: AvailabilityQuery,
    timeoutMs: number,
  ): Promise<AvailabilityResult>;
}
