import { Router, type Request, type Response } from 'express';
import { isValidIsoDate } from '../lib/dateRollover';
import { validateTrainSearchRequest } from '../lib/validation';
import {
  QUOTA_OPTIONS,
  TRAVEL_CLASSES,
  type DataMode,
  type QuotaCode,
  type TravelClass,
} from '../types/railway';
import { LIVE_DISCONNECTED_MESSAGE } from './providers/DisconnectedLiveAdapter';
import { railwayService } from './services/railwayService';

const VALID_CLASSES = new Set<string>(TRAVEL_CLASSES);
const VALID_QUOTAS = new Set<string>(QUOTA_OPTIONS.map((q) => q.code));

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'local';
}

export function createRailwayApiRouter(): Router {
  const router = Router();

  // Sliding-window rate limiter across all /api routes
  router.use((req: Request, res: Response, next) => {
    const clientKey = getClientKey(req);
    const limit = railwayService.checkRateLimit(clientKey);
    res.setHeader('X-RateLimit-Remaining', String(limit.remaining));
    if (!limit.allowed) {
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please wait a minute before querying again.',
        },
      });
      return;
    }
    next();
  });

  // GET /api/health
  router.get('/health', (req: Request, res: Response) => {
    const status = railwayService.getConnectionStatus(getClientKey(req));
    res.json({
      status: 'ok',
      service: 'Railway AI Finder – Logic 6.0',
      timestamp: new Date().toISOString(),
      apiConnection: {
        statusLabel: status.statusLabel,
        connected: status.connected,
        providerName: status.providerName,
      },
      disconnectedNotice: status.connected ? undefined : LIVE_DISCONNECTED_MESSAGE,
    });
  });

  // GET /api/connection/status
  router.get('/connection/status', (req: Request, res: Response) => {
    const status = railwayService.getConnectionStatus(getClientKey(req));
    res.json(status);
  });

  // POST /api/connection/test
  router.post('/connection/test', async (req: Request, res: Response) => {
    const result = await railwayService.testLiveConnection();
    const status = railwayService.getConnectionStatus(getClientKey(req));
    res.json({
      testResult: result,
      connectionStatus: status,
    });
  });

  // GET /api/demo/trains
  router.get('/demo/trains', (_req: Request, res: Response) => {
    res.json({
      isSimulated: true,
      disclaimer:
        'SIMULATED DEMO DATA — Obviously fictional train numbers and station codes for offline Logic 6.0 testing.',
      presets: railwayService.getDemoPresets(),
    });
  });

  // GET /api/train/:trainNumber/schedule
  router.get('/train/:trainNumber/schedule', async (req: Request, res: Response) => {
    const trainNumber = String(req.params.trainNumber ?? '').trim();
    const journeyDate = String(req.query.journeyDate ?? '').trim();
    const mode: DataMode = req.query.mode === 'demo' ? 'demo' : 'live';

    if (!/^\d{5}$/.test(trainNumber)) {
      res.status(400).json({
        error: {
          code: 'INVALID_TRAIN_NUMBER',
          message: 'Train number must be exactly 5 numeric digits.',
        },
      });
      return;
    }

    if (!isValidIsoDate(journeyDate)) {
      res.status(400).json({
        error: {
          code: 'INVALID_JOURNEY_DATE',
          message: 'Query parameter journeyDate must be a valid YYYY-MM-DD date.',
        },
      });
      return;
    }

    try {
      const schedule = await railwayService.getTrainSchedule(
        trainNumber,
        journeyDate,
        mode,
      );
      res.json(schedule);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to retrieve train schedule.';
      const statusCode = message === LIVE_DISCONNECTED_MESSAGE ? 503 : 404;
      res.status(statusCode).json({
        error: {
          code: statusCode === 503 ? 'API_NOT_CONNECTED' : 'SCHEDULE_UNAVAILABLE',
          message,
        },
      });
    }
  });

  // POST /api/availability
  router.post('/availability', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const trainNumber = String(body.trainNumber ?? '').trim();
    const fromStation = String(body.fromStation ?? '').trim().toUpperCase();
    const toStation = String(body.toStation ?? '').trim().toUpperCase();
    const originatingJourneyDate = String(
      body.originatingJourneyDate ?? body.journeyDate ?? '',
    ).trim();
    const boardingDate = String(
      body.boardingDate ?? originatingJourneyDate,
    ).trim();
    const travelClass = String(body.travelClass ?? '').trim().toUpperCase();
    const quota = String(body.quota ?? 'GN').trim().toUpperCase();
    const passengerCount = Number(body.passengerCount ?? 1);
    const mode: DataMode = body.mode === 'demo' ? 'demo' : 'live';

    if (!/^\d{5}$/.test(trainNumber)) {
      res.status(400).json({
        error: { code: 'INVALID_TRAIN_NUMBER', message: 'Train number must be 5 digits.' },
      });
      return;
    }
    if (!fromStation || !toStation || fromStation === toStation) {
      res.status(400).json({
        error: {
          code: 'INVALID_STATIONS',
          message: 'Distinct fromStation and toStation codes are required.',
        },
      });
      return;
    }
    if (!isValidIsoDate(originatingJourneyDate) || !isValidIsoDate(boardingDate)) {
      res.status(400).json({
        error: {
          code: 'INVALID_JOURNEY_DATE',
          message: 'Valid YYYY-MM-DD originatingJourneyDate and boardingDate are required.',
        },
      });
      return;
    }
    if (!VALID_CLASSES.has(travelClass)) {
      res.status(400).json({
        error: { code: 'INVALID_CLASS', message: 'Invalid travel class code.' },
      });
      return;
    }
    if (!VALID_QUOTAS.has(quota)) {
      res.status(400).json({
        error: { code: 'INVALID_QUOTA', message: 'Invalid quota code.' },
      });
      return;
    }
    if (!Number.isInteger(passengerCount) || passengerCount < 1 || passengerCount > 6) {
      res.status(400).json({
        error: {
          code: 'INVALID_PASSENGER_COUNT',
          message: 'Passenger count must be between 1 and 6.',
        },
      });
      return;
    }

    const { result } = await railwayService.checkAvailability(
      {
        trainNumber,
        fromStation,
        toStation,
        originatingJourneyDate,
        boardingDate,
        travelClass: travelClass as TravelClass,
        quota: quota as QuotaCode,
        passengerCount,
      },
      mode,
    );

    res.status(result.status === 'API ERROR' ? 503 : 200).json(result);
  });

  // POST /api/search/validate
  router.post('/search/validate', (req: Request, res: Response) => {
    const validation = validateTrainSearchRequest(req.body);
    res.status(validation.valid ? 200 : 400).json(validation);
  });

  // POST /api/search
  router.post('/search', async (req: Request, res: Response) => {
    const validation = validateTrainSearchRequest(req.body);
    if (!validation.valid) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Please correct the highlighted search fields.',
          issues: validation.issues,
        },
      });
      return;
    }

    try {
      const response = await railwayService.executeSearch(validation.normalized);
      res.status(200).json(response);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to execute train search.';
      res.status(400).json({
        error: {
          code: 'SEARCH_ERROR',
          message,
        },
      });
    }
  });

  return router;
}
