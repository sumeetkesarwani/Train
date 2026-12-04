import { sanitizeLimits, validateTrainSearchRequest } from '../../lib/validation';
import type {
  ApiConnectionStatus,
  AvailabilityQuery,
  AvailabilityResult,
  DataMode,
  DemoTrainPreset,
  TrainSchedule,
  TrainSearchRequest,
  TrainSearchResponse,
} from '../../types/railway';
import { runLogic6Search } from '../engine/logic6Engine';
import {
  DisconnectedLiveAdapter,
  LIVE_DISCONNECTED_MESSAGE,
} from '../providers/DisconnectedLiveAdapter';
import { HttpRailwayAdapter } from '../providers/HttpRailwayAdapter';
import type {
  IRailwayProviderAdapter,
  ProviderTestResult,
} from '../providers/RailwayApiAdapter';
import {
  getDemoTrainPresets,
  SimulatedDemoAdapter,
} from '../providers/SimulatedDemoAdapter';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 90_000; // 90 seconds short TTL to prevent duplicate provider calls
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;

/**
 * Central Railway Service orchestrating:
 * - Strict separation of Live Provider vs. Simulated Demo Provider
 * - Server-side environment credential loading (RAILWAY_API_BASE_URL, RAILWAY_API_KEY)
 * - In-memory TTL caching & in-flight request deduplication
 * - Sliding-window rate limiting per client IP
 * - Connection diagnostics & request metrics without ever leaking secrets
 */
export class RailwayService {
  private readonly liveAdapter: IRailwayProviderAdapter;
  private readonly demoAdapter: SimulatedDemoAdapter;
  private readonly defaultTimeoutMs: number;

  private readonly scheduleCache = new Map<string, CacheEntry<TrainSchedule>>();
  private readonly availabilityCache = new Map<string, CacheEntry<AvailabilityResult>>();
  private readonly inflightAvailability = new Map<string, Promise<AvailabilityResult>>();
  private readonly rateLimitBuckets = new Map<string, number[]>();

  private lastSuccessfulTest: string | null = null;
  private lastTestMessage = LIVE_DISCONNECTED_MESSAGE;
  private totalRequests = 0;
  private liveRequests = 0;
  private demoRequests = 0;
  private cacheHits = 0;
  private readonly recentErrors: {
    timestamp: string;
    endpoint: string;
    message: string;
  }[] = [];

  constructor(env: NodeJS.ProcessEnv = process.env) {
    const rawBaseUrl = (env.RAILWAY_API_BASE_URL ?? '').trim();
    const rawApiKey = (env.RAILWAY_API_KEY ?? '').trim();
    const isPlaceholder = (val: string) =>
      val.length === 0 ||
      /^MY_/i.test(val) ||
      /^YOUR_/i.test(val) ||
      val.includes('authorized-provider.example');

    const baseUrl = isPlaceholder(rawBaseUrl) ? '' : rawBaseUrl;
    const apiKey = isPlaceholder(rawApiKey) ? '' : rawApiKey;
    const providerName = (env.RAILWAY_API_PROVIDER_NAME ?? '').trim();
    const timeoutParsed = Number(env.RAILWAY_API_TIMEOUT_MS ?? 8000);
    this.defaultTimeoutMs =
      Number.isFinite(timeoutParsed) && timeoutParsed >= 1000 && timeoutParsed <= 20000
        ? timeoutParsed
        : 8000;

    this.demoAdapter = new SimulatedDemoAdapter();

    if (baseUrl.length > 0 && apiKey.length > 0) {
      try {
        this.liveAdapter = new HttpRailwayAdapter({
          baseUrl,
          apiKey,
          providerName: providerName || 'Authorized Railway HTTP Provider',
        });
        this.lastTestMessage =
          'Environment credentials detected. Click "Test Connection" to verify upstream provider reachability.';
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Invalid RAILWAY_API_BASE_URL configuration.';
        this.liveAdapter = new DisconnectedLiveAdapter({
          providerName: providerName || 'Misconfigured Railway Provider',
          baseUrlConfigured: true,
          apiKeyConfigured: true,
        });
        this.recordError('startup:config', msg);
        this.lastTestMessage = msg;
      }
    } else {
      this.liveAdapter = new DisconnectedLiveAdapter({
        providerName: providerName || 'Authorized Railway Provider (Not Configured)',
        baseUrlConfigured: baseUrl.length > 0,
        apiKeyConfigured: apiKey.length > 0,
      });
    }
  }

  private recordError(endpoint: string, message: string): void {
    this.recentErrors.unshift({
      timestamp: new Date().toISOString(),
      endpoint,
      message,
    });
    if (this.recentErrors.length > 12) {
      this.recentErrors.length = 12;
    }
  }

  private getAdapter(mode: DataMode): IRailwayProviderAdapter {
    return mode === 'demo' ? this.demoAdapter : this.liveAdapter;
  }

  checkRateLimit(clientKey: string): { allowed: boolean; remaining: number } {
    const now = Date.now();
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    const timestamps = (this.rateLimitBuckets.get(clientKey) ?? []).filter(
      (ts) => ts > cutoff,
    );

    if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
      this.rateLimitBuckets.set(clientKey, timestamps);
      return { allowed: false, remaining: 0 };
    }

    timestamps.push(now);
    this.rateLimitBuckets.set(clientKey, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - timestamps.length),
    };
  }

  getConnectionStatus(clientKey = 'global'): ApiConnectionStatus {
    const meta = this.liveAdapter.getMetadata();
    const now = Date.now();
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    const activeCount = (this.rateLimitBuckets.get(clientKey) ?? []).filter(
      (ts) => ts > cutoff,
    ).length;

    return {
      providerName: meta.providerName,
      adapterType: meta.adapterType === 'HTTP_EXTERNAL' ? 'HTTP_EXTERNAL' : 'DISCONNECTED',
      connected: meta.isConnected,
      statusLabel: meta.isConnected ? 'CONNECTED' : 'NOT CONNECTED',
      baseUrlConfigured: meta.baseUrlConfigured,
      apiKeyConfigured: meta.apiKeyConfigured,
      lastSuccessfulTest: this.lastSuccessfulTest,
      lastTestMessage: this.lastTestMessage,
      availableFeatures: [
        {
          key: 'trainSchedule',
          label: 'Train Schedule & Route',
          supportedByAdapter: meta.supportedFeatures.trainSchedule,
          activeLive: meta.isConnected,
        },
        {
          key: 'stationList',
          label: 'Station List & Codes',
          supportedByAdapter: meta.supportedFeatures.stationList,
          activeLive: meta.isConnected,
        },
        {
          key: 'seatAvailability',
          label: 'Seat Availability Matrix',
          supportedByAdapter: meta.supportedFeatures.seatAvailability,
          activeLive: meta.isConnected,
        },
        {
          key: 'fare',
          label: 'Fare Lookup (Informational)',
          supportedByAdapter: meta.supportedFeatures.fare,
          activeLive: meta.isConnected,
        },
        {
          key: 'quota',
          label: 'Quota Support (GN / TQ / PT / LD / SS)',
          supportedByAdapter: meta.supportedFeatures.quota,
          activeLive: meta.isConnected,
        },
        {
          key: 'travelClass',
          label: 'Class Filtering (SL–1A, CC, EC, 2S)',
          supportedByAdapter: meta.supportedFeatures.travelClass,
          activeLive: meta.isConnected,
        },
        {
          key: 'journeyDate',
          label: 'Overnight Originating Journey Date',
          supportedByAdapter: meta.supportedFeatures.journeyDate,
          activeLive: meta.isConnected,
        },
      ],
      usage: {
        totalRequests: this.totalRequests,
        liveRequests: this.liveRequests,
        demoRequests: this.demoRequests,
        cacheHits: this.cacheHits,
        rateLimitRemaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - activeCount),
        rateLimitMaxPerMinute: RATE_LIMIT_MAX_REQUESTS,
      },
      errors: [...this.recentErrors],
    };
  }

  async testLiveConnection(): Promise<ProviderTestResult> {
    const result = await this.liveAdapter.testConnection(this.defaultTimeoutMs);
    this.lastTestMessage = result.message;
    if (result.ok) {
      this.lastSuccessfulTest = result.testedAt;
    } else {
      this.recordError('POST /api/connection/test', result.message);
    }
    return result;
  }

  getDemoPresets(): DemoTrainPreset[] {
    return getDemoTrainPresets();
  }

  async getTrainSchedule(
    trainNumber: string,
    journeyDate: string,
    mode: DataMode,
  ): Promise<TrainSchedule> {
    const cacheKey = `${mode}:sched:${trainNumber}:${journeyDate}`;
    const cached = this.scheduleCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      this.cacheHits += 1;
      return cached.value;
    }

    this.totalRequests += 1;
    if (mode === 'demo') this.demoRequests += 1;
    else this.liveRequests += 1;

    const adapter = this.getAdapter(mode);
    try {
      const schedule = await adapter.getTrainSchedule(
        trainNumber,
        journeyDate,
        this.defaultTimeoutMs,
      );
      this.scheduleCache.set(cacheKey, {
        value: schedule,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return schedule;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Schedule retrieval failed.';
      this.recordError(`GET /api/train/${trainNumber}/schedule`, msg);
      throw err;
    }
  }

  async checkAvailability(
    query: AvailabilityQuery,
    mode: DataMode,
    timeoutMs = this.defaultTimeoutMs,
  ): Promise<{ result: AvailabilityResult; fromCache: boolean }> {
    const cacheKey = [
      mode,
      query.trainNumber,
      query.fromStation.toUpperCase(),
      query.toStation.toUpperCase(),
      query.originatingJourneyDate,
      query.travelClass,
      query.quota,
      query.passengerCount,
    ].join(':');

    const cached = this.availabilityCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      this.cacheHits += 1;
      return {
        result: { ...cached.value, cached: true },
        fromCache: true,
      };
    }

    // Deduplicate concurrent identical requests in flight
    const inflight = this.inflightAvailability.get(cacheKey);
    if (inflight) {
      const awaited = await inflight;
      return { result: { ...awaited, cached: true }, fromCache: true };
    }

    this.totalRequests += 1;
    if (mode === 'demo') this.demoRequests += 1;
    else this.liveRequests += 1;

    const adapter = this.getAdapter(mode);
    const promise = adapter
      .getSeatAvailability(query, timeoutMs)
      .then((res) => {
        if (res.status !== 'API ERROR') {
          this.availabilityCache.set(cacheKey, {
            value: res,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
        } else if (res.errorMessage) {
          this.recordError('POST /api/availability', res.errorMessage);
        }
        return res;
      })
      .finally(() => {
        this.inflightAvailability.delete(cacheKey);
      });

    this.inflightAvailability.set(cacheKey, promise);
    const result = await promise;
    return { result, fromCache: false };
  }

  async executeSearch(rawInput: unknown): Promise<TrainSearchResponse> {
    const validation = validateTrainSearchRequest(rawInput);
    if (!validation.valid || !validation.normalized) {
      throw Object.assign(new Error('Invalid search request parameters.'), {
        statusCode: 400,
        issues: validation.issues,
      });
    }

    const req: TrainSearchRequest = validation.normalized;
    const limits = sanitizeLimits(req.limits);
    const liveMeta = this.liveAdapter.getMetadata();

    // Strict guard: live mode when disconnected must never run demo data or invent results
    if (req.mode === 'live' && !liveMeta.isConnected) {
      this.recordError('POST /api/search', LIVE_DISCONNECTED_MESSAGE);
      return {
        searchId: `L6-OFFLINE`,
        timestamp: new Date().toISOString(),
        mode: 'live',
        isSimulated: false,
        verifiedLive: false,
        dataSource: 'LIVE_DISCONNECTED',
        apiConnected: false,
        disconnectedNotice: LIVE_DISCONNECTED_MESSAGE,
        request: req,
        train: null,
        directAvailability: [],
        stage1Combinations: [],
        stage2Combinations: [],
        bestCombination: null,
        alternativeCombinations: [],
        rejectedTraces: [],
        deterministicExplanation: [
          LIVE_DISCONNECTED_MESSAGE,
          'Configure RAILWAY_API_BASE_URL and RAILWAY_API_KEY in backend environment variables to run live searches, or explicitly switch to DEMO MODE (SIMULATED) to test Logic 6.0 with fictional sample trains.',
        ],
        metrics: {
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
        },
        error: {
          code: 'API_NOT_CONNECTED',
          message: LIVE_DISCONNECTED_MESSAGE,
        },
      };
    }

    const schedule = await this.getTrainSchedule(
      req.trainNumber,
      req.journeyDate,
      req.mode,
    );

    return runLogic6Search({
      request: req,
      schedule,
      apiConnected: liveMeta.isConnected,
      disconnectedNotice: liveMeta.isConnected ? undefined : LIVE_DISCONNECTED_MESSAGE,
      fetcher: {
        fetchAvailability: (query) =>
          this.checkAvailability(query, req.mode, limits.requestTimeoutMs),
      },
    });
  }
}

export const railwayService = new RailwayService();
