import {
  DEFAULT_SEARCH_LIMITS,
  QUOTA_OPTIONS,
  TRAVEL_CLASSES,
  type QuotaCode,
  type SearchLimitsConfig,
  type TrainSearchRequest,
  type TravelClass,
  type ValidationIssue,
  type ValidationResult,
} from '../types/railway';
import { isValidIsoDate } from './dateRollover';

const TRAIN_NUMBER_REGEX = /^\d{5}$/;
const STATION_INPUT_REGEX = /^[A-Za-z0-9\s.&()-]{2,48}$/;

const VALID_QUOTAS = new Set<string>(QUOTA_OPTIONS.map((q) => q.code));
const VALID_CLASSES = new Set<string>(TRAVEL_CLASSES);

export function sanitizeLimits(partial?: Partial<SearchLimitsConfig>): SearchLimitsConfig {
  const maxRequests = clampInt(
    partial?.maxRequests ?? DEFAULT_SEARCH_LIMITS.maxRequests,
    5,
    120,
  );
  const maxTickets = clampInt(
    partial?.maxTickets ?? DEFAULT_SEARCH_LIMITS.maxTickets,
    1,
    4,
  );
  const requestTimeoutMs = clampInt(
    partial?.requestTimeoutMs ?? DEFAULT_SEARCH_LIMITS.requestTimeoutMs,
    1000,
    20000,
  );

  return {
    maxRequests,
    maxTickets,
    allowStage2Extended:
      partial?.allowStage2Extended ?? DEFAULT_SEARCH_LIMITS.allowStage2Extended,
    allowIndependentGapAuthority:
      partial?.allowIndependentGapAuthority ??
      DEFAULT_SEARCH_LIMITS.allowIndependentGapAuthority,
    independentGapAuthorityNote: (partial?.independentGapAuthorityNote ?? '').trim().slice(0, 180),
    requestTimeoutMs,
  };
}

function clampInt(value: unknown, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(num)));
}

/**
 * Normalizes and validates all mandatory and optional fields of a Logic 6.0 train search request.
 * Used identically on client and server so rules never diverge.
 */
export function validateTrainSearchRequest(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!input || typeof input !== 'object') {
    return {
      valid: false,
      issues: [{ field: 'form', message: 'Search payload must be a valid JSON object.' }],
    };
  }

  const raw = input as Partial<TrainSearchRequest>;

  const trainNumber = String(raw.trainNumber ?? '').trim();
  if (!trainNumber) {
    issues.push({
      field: 'trainNumber',
      message: 'Train number is mandatory (5-digit Indian Railways train number).',
    });
  } else if (!TRAIN_NUMBER_REGEX.test(trainNumber)) {
    issues.push({
      field: 'trainNumber',
      message: 'Train number must be exactly 5 numeric digits (e.g. 12951 or demo 99001).',
    });
  }

  const trainName = raw.trainName ? String(raw.trainName).trim().slice(0, 80) : undefined;

  const journeyDate = String(raw.journeyDate ?? '').trim();
  if (!journeyDate) {
    issues.push({
      field: 'journeyDate',
      message: 'Originating journey date is mandatory (YYYY-MM-DD).',
    });
  } else if (!isValidIsoDate(journeyDate)) {
    issues.push({
      field: 'journeyDate',
      message: 'Journey date must be a valid calendar date in YYYY-MM-DD format.',
    });
  }

  const originStation = String(raw.originStation ?? '').trim();
  if (!originStation) {
    issues.push({
      field: 'originStation',
      message: 'Origin station A (station code or name) is mandatory.',
    });
  } else if (!STATION_INPUT_REGEX.test(originStation)) {
    issues.push({
      field: 'originStation',
      message: 'Origin station must be 2–48 valid alphanumeric characters.',
    });
  }

  const destinationStation = String(raw.destinationStation ?? '').trim();
  if (!destinationStation) {
    issues.push({
      field: 'destinationStation',
      message: 'Actual destination station C (station code or name) is mandatory.',
    });
  } else if (!STATION_INPUT_REGEX.test(destinationStation)) {
    issues.push({
      field: 'destinationStation',
      message: 'Destination station must be 2–48 valid alphanumeric characters.',
    });
  }

  if (
    originStation &&
    destinationStation &&
    originStation.toUpperCase() === destinationStation.toUpperCase()
  ) {
    issues.push({
      field: 'destinationStation',
      message: 'Actual destination station C must be different from origin station A.',
    });
  }

  const passengerCountNum = Number(raw.passengerCount);
  if (
    !Number.isInteger(passengerCountNum) ||
    passengerCountNum < 1 ||
    passengerCountNum > 6
  ) {
    issues.push({
      field: 'passengerCount',
      message: 'Passenger count must be a whole number between 1 and 6.',
    });
  }

  const rawClasses = Array.isArray(raw.preferredClasses) ? raw.preferredClasses : [];
  const dedupedClasses: TravelClass[] = [];
  for (const c of rawClasses) {
    const code = String(c).trim().toUpperCase();
    if (VALID_CLASSES.has(code) && !dedupedClasses.includes(code as TravelClass)) {
      dedupedClasses.push(code as TravelClass);
    }
  }
  if (dedupedClasses.length === 0) {
    issues.push({
      field: 'preferredClasses',
      message: 'Select at least one preferred travel class (SL, 3A, 3E, 2A, 1A, CC, EC, 2S).',
    });
  }

  const quotaRaw = String(raw.quota ?? '').trim().toUpperCase();
  if (!VALID_QUOTAS.has(quotaRaw)) {
    issues.push({
      field: 'quota',
      message: 'Select a valid quota (General, Tatkal, Premium Tatkal, Ladies, or Senior Citizen).',
    });
  }

  const mode = raw.mode === 'demo' ? 'demo' : 'live';
  const limits = sanitizeLimits(raw.limits);

  if (issues.length > 0) {
    return { valid: false, issues };
  }

  return {
    valid: true,
    issues: [],
    normalized: {
      trainNumber,
      trainName,
      journeyDate,
      originStation,
      destinationStation,
      passengerCount: passengerCountNum,
      preferredClasses: dedupedClasses,
      quota: quotaRaw as QuotaCode,
      mode,
      limits,
    },
  };
}
