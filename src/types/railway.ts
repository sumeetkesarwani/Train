export type TravelClass = 'SL' | '3A' | '3E' | '2A' | '1A' | 'CC' | 'EC' | '2S';

export const TRAVEL_CLASSES: readonly TravelClass[] = [
  'SL',
  '3A',
  '3E',
  '2A',
  '1A',
  'CC',
  'EC',
  '2S',
] as const;

export const TRAVEL_CLASS_LABELS: Record<TravelClass, string> = {
  SL: 'Sleeper (SL)',
  '3A': 'AC 3 Tier (3A)',
  '3E': 'AC 3 Economy (3E)',
  '2A': 'AC 2 Tier (2A)',
  '1A': 'AC First Class (1A)',
  CC: 'AC Chair Car (CC)',
  EC: 'Exec. Chair Car (EC)',
  '2S': 'Second Sitting (2S)',
};

export type QuotaCode = 'GN' | 'TQ' | 'PT' | 'LD' | 'SS';

export interface QuotaDefinition {
  code: QuotaCode;
  label: string;
  eligibilityNote: string;
}

export const QUOTA_OPTIONS: readonly QuotaDefinition[] = [
  {
    code: 'GN',
    label: 'General',
    eligibilityNote: 'Standard reservation quota open to all passengers.',
  },
  {
    code: 'TQ',
    label: 'Tatkal',
    eligibilityNote: 'Short-notice booking subject to Tatkal booking window and train eligibility.',
  },
  {
    code: 'PT',
    label: 'Premium Tatkal',
    eligibilityNote: 'Dynamic-fare Tatkal quota available only on designated trains.',
  },
  {
    code: 'LD',
    label: 'Ladies',
    eligibilityNote: 'Eligible for female passengers and children under 12 travelling alone where allocated.',
  },
  {
    code: 'SS',
    label: 'Senior Citizen',
    eligibilityNote: 'Lower-berth quota for eligible senior citizens (male 60+, female 45+ travelling alone or in pairs).',
  },
] as const;

export type AvailabilityStatus =
  | 'CONFIRMED'
  | 'WAITLIST'
  | 'RAC'
  | 'UNAVAILABLE'
  | 'NOT CHECKED'
  | 'API ERROR';

export type DataMode = 'live' | 'demo';

export interface RawStationStop {
  sequence: number;
  stationCode: string;
  stationName: string;
  distanceKm: number;
  /** 0 for departure day from train origin, 1 for next calendar day, etc. */
  arrivalDayOffset: number;
  departureDayOffset: number;
  /** 24-hour HH:mm or null at origin */
  arrivalTime: string | null;
  /** 24-hour HH:mm or null at terminal destination */
  departureTime: string | null;
  haltMinutes: number;
  platform?: string;
}

export interface ResolvedStationStop extends RawStationStop {
  arrivalDate: string | null; // YYYY-MM-DD
  departureDate: string | null; // YYYY-MM-DD
  arrivalDisplay: string;
  departureDisplay: string;
  dayNumber: number; // 1-indexed journey day (arrivalDayOffset + 1 or departureDayOffset + 1)
}

export interface TrainSchedule {
  trainNumber: string;
  trainName: string;
  originatingJourneyDate: string; // YYYY-MM-DD of train run from its origin
  sourceStationCode: string;
  sourceStationName: string;
  terminalStationCode: string;
  terminalStationName: string;
  availableClasses: TravelClass[];
  availableQuotas: QuotaCode[];
  stops: ResolvedStationStop[];
  isSimulated: boolean;
  dataSource: string;
  disclaimer?: string;
}

export interface AvailabilityQuery {
  trainNumber: string;
  fromStation: string;
  toStation: string;
  /** Train's originating departure date for this exact run (NEVER blindly shifted!) */
  originatingJourneyDate: string;
  /** Computed local calendar date when passenger boards at fromStation */
  boardingDate: string;
  travelClass: TravelClass;
  quota: QuotaCode;
  passengerCount: number;
}

export interface PassengerAllocation {
  passengerIndex: number; // 1..6
  status: AvailabilityStatus;
  detail: string;
}

export interface AvailabilityResult {
  query: AvailabilityQuery;
  status: AvailabilityStatus;
  rawStatusText: string;
  confirmedSeatsAvailable: number;
  allPassengersConfirmed: boolean;
  passengerBreakdown: PassengerAllocation[];
  farePerPassengerInr: number | null;
  totalFareInr: number | null;
  isSimulated: boolean;
  verifiedLive: boolean;
  dataSource: string;
  checkedAt: string;
  cached?: boolean;
  errorMessage?: string;
}

export interface SearchLimitsConfig {
  maxRequests: number;
  maxTickets: number; // 2 or 3 (or up to 4)
  allowStage2Extended: boolean;
  allowIndependentGapAuthority: boolean;
  independentGapAuthorityNote?: string;
  requestTimeoutMs: number;
}

export const DEFAULT_SEARCH_LIMITS: SearchLimitsConfig = {
  maxRequests: 45,
  maxTickets: 3,
  allowStage2Extended: true,
  allowIndependentGapAuthority: false,
  independentGapAuthorityNote: '',
  requestTimeoutMs: 8000,
};

export interface TrainSearchRequest {
  trainNumber: string;
  trainName?: string;
  journeyDate: string; // YYYY-MM-DD originating departure date
  originStation: string; // Station A code or name
  destinationStation: string; // Actual Destination C code or name
  passengerCount: number; // 1..6
  preferredClasses: TravelClass[];
  quota: QuotaCode;
  mode: DataMode;
  limits?: Partial<SearchLimitsConfig>;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  normalized?: TrainSearchRequest;
}

export interface TicketSegment {
  ticketIndex: number;
  fromStationCode: string;
  fromStationName: string;
  fromSequence: number;
  toStationCode: string;
  toStationName: string;
  toSequence: number;
  distanceKm: number;
  travelClass: TravelClass;
  quota: QuotaCode;
  originatingJourneyDate: string;
  boardingDate: string;
  boardingTime: string;
  alightingDate: string;
  alightingTime: string;
  status: AvailabilityStatus;
  rawStatusText: string;
  confirmedSeatsAvailable: number;
  allPassengersConfirmed: boolean;
  passengerBreakdown: PassengerAllocation[];
  farePerPassengerInr: number | null;
  totalFareInr: number | null;
  isSimulated: boolean;
  verifiedLive: boolean;
  isExtendedBeyondC: boolean;
}

export interface SwitchingPoint {
  betweenTickets: [number, number];
  stationCode: string;
  stationName: string;
  arrivalDate: string;
  arrivalTime: string;
  departureDate: string;
  departureTime: string;
  connectionType: 'EXACT_CONNECTION' | 'OVERLAP' | 'AUTHORIZED_GAP';
  overlapStations: number;
  overlapKm: number;
  classChange: boolean;
  fromClass: TravelClass;
  toClass: TravelClass;
}

export interface JourneyContinuityAudit {
  totalTickets: number;
  hasOverlap: boolean;
  overlapStationsTotal: number;
  overlapKmTotal: number;
  switchingPoints: SwitchingPoint[];
  hasUncoveredGap: boolean;
  gapDetails: string | null;
  legalCoverageValid: boolean;
  legalCoverageSummary: string;
  legalWarnings: string[];
  classChangesCount: number;
  classSequence: TravelClass[];
}

export interface TicketCombination {
  id: string;
  stage: 'STAGE_1_DIRECT' | 'STAGE_1_SPLIT' | 'STAGE_2_EXTENDED';
  rank: number;
  tickets: TicketSegment[];
  allPassengersConfirmed: boolean;
  verifiedLive: boolean;
  isSimulated: boolean;
  totalFareInr: number | null; // Informational only — never used for ranking
  continuity: JourneyContinuityAudit;
  extendedBeyondStationCode: string | null;
  extendedBeyondStationName: string | null;
  logicSummary: string;
}

export interface RejectedCombinationTrace {
  segmentsLabel: string;
  reason: string;
  type: 'GAP_REJECTED' | 'NOT_CONFIRMED' | 'BUDGET_LIMIT';
}

export interface EngineAuditMetrics {
  requestsIssued: number;
  cacheHits: number;
  deduplicatedQueries: number;
  maxRequestsLimit: number;
  budgetExhausted: boolean;
  stage1EvaluatedCount: number;
  stage2Triggered: boolean;
  stage2EvaluatedCount: number;
  rejectedGapsCount: number;
  executionTimeMs: number;
}

export interface TrainSearchResponse {
  searchId: string;
  timestamp: string;
  mode: DataMode;
  isSimulated: boolean;
  verifiedLive: boolean;
  dataSource: string;
  apiConnected: boolean;
  disconnectedNotice?: string;
  request: TrainSearchRequest;
  train: {
    trainNumber: string;
    trainName: string;
    originatingJourneyDate: string;
    originStation: ResolvedStationStop;
    destinationStation: ResolvedStationStop;
    fullRoute: ResolvedStationStop[];
    segmentRouteAtoC: ResolvedStationStop[];
    extendedStationsBeyondC: ResolvedStationStop[];
  } | null;
  directAvailability: AvailabilityResult[];
  stage1Combinations: TicketCombination[];
  stage2Combinations: TicketCombination[];
  bestCombination: TicketCombination | null;
  alternativeCombinations: TicketCombination[];
  rejectedTraces: RejectedCombinationTrace[];
  deterministicExplanation: string[];
  metrics: EngineAuditMetrics;
  error?: {
    code: string;
    message: string;
  };
}

export interface ApiConnectionStatus {
  providerName: string;
  adapterType: 'DISCONNECTED' | 'HTTP_EXTERNAL';
  connected: boolean;
  statusLabel: 'NOT CONNECTED' | 'CONNECTED' | 'ERROR';
  baseUrlConfigured: boolean;
  apiKeyConfigured: boolean;
  lastSuccessfulTest: string | null;
  lastTestMessage: string;
  availableFeatures: {
    key: string;
    label: string;
    supportedByAdapter: boolean;
    activeLive: boolean;
  }[];
  usage: {
    totalRequests: number;
    liveRequests: number;
    demoRequests: number;
    cacheHits: number;
    rateLimitRemaining: number;
    rateLimitMaxPerMinute: number;
  };
  errors: {
    timestamp: string;
    endpoint: string;
    message: string;
  }[];
}

export interface DemoTrainPreset {
  trainNumber: string;
  trainName: string;
  scenarioTitle: string;
  scenarioDescription: string;
  recommendedDate: string;
  originStation: string;
  destinationStation: string;
  passengerCount: number;
  preferredClasses: TravelClass[];
  quota: QuotaCode;
}

export interface SearchHistoryEntry {
  id: string;
  savedAt: string;
  mode: DataMode;
  isSimulated: boolean;
  trainNumber: string;
  trainName: string;
  journeyDate: string;
  originStation: string;
  destinationStation: string;
  passengerCount: number;
  quota: QuotaCode;
  preferredClasses: TravelClass[];
  bestOutcomeLabel: string;
  totalTickets: number | null;
  response: TrainSearchResponse;
}
