import { isValidIsoDate } from '../../src/lib/dateRollover';
import { validateTrainSearchRequest } from '../../src/lib/validation';
import { railwayService } from '../../src/server/services/railwayService';
import {
  QUOTA_OPTIONS,
  TRAVEL_CLASSES,
  type DataMode,
  type QuotaCode,
  type TravelClass,
} from '../../src/types/railway';
import { LIVE_DISCONNECTED_MESSAGE } from '../../src/server/providers/DisconnectedLiveAdapter';

/**
 * Netlify Functions v2 (Web Standard Request/Response) adapter.
 * Reuses the exact same provider-independent RailwayService and Logic 6.0 engine
 * without duplicating business logic.
 */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  // Strip either "/.netlify/functions/api" or "/api" prefix
  const normalizedPath = url.pathname
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '') || '/';

  const clientKey =
    req.headers.get('x-nf-client-connection-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'netlify';

  const limit = railwayService.checkRateLimit(clientKey);
  if (!limit.allowed) {
    return jsonResponse(
      {
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please wait a minute before querying again.',
        },
      },
      429,
    );
  }

  try {
    if (req.method === 'GET' && normalizedPath === '/health') {
      const status = railwayService.getConnectionStatus(clientKey);
      return jsonResponse({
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
    }

    if (req.method === 'GET' && normalizedPath === '/connection/status') {
      return jsonResponse(railwayService.getConnectionStatus(clientKey));
    }

    if (req.method === 'POST' && normalizedPath === '/connection/test') {
      const testResult = await railwayService.testLiveConnection();
      const connectionStatus = railwayService.getConnectionStatus(clientKey);
      return jsonResponse({ testResult, connectionStatus });
    }

    if (req.method === 'GET' && normalizedPath === '/demo/trains') {
      return jsonResponse({
        isSimulated: true,
        disclaimer:
          'SIMULATED DEMO DATA — Obviously fictional train numbers and station codes for offline Logic 6.0 testing.',
        presets: railwayService.getDemoPresets(),
      });
    }

    const scheduleMatch = /^\/train\/(\d{5})\/schedule$/.exec(normalizedPath);
    if (req.method === 'GET' && scheduleMatch) {
      const trainNumber = scheduleMatch[1];
      const journeyDate = (url.searchParams.get('journeyDate') ?? '').trim();
      const mode: DataMode = url.searchParams.get('mode') === 'demo' ? 'demo' : 'live';

      if (!isValidIsoDate(journeyDate)) {
        return jsonResponse(
          {
            error: {
              code: 'INVALID_JOURNEY_DATE',
              message: 'Query parameter journeyDate must be YYYY-MM-DD.',
            },
          },
          400,
        );
      }

      const schedule = await railwayService.getTrainSchedule(trainNumber, journeyDate, mode);
      return jsonResponse(schedule);
    }

    if (req.method === 'POST' && normalizedPath === '/availability') {
      const body = (await req.json()) as Record<string, unknown>;
      const trainNumber = String(body.trainNumber ?? '').trim();
      const fromStation = String(body.fromStation ?? '').trim().toUpperCase();
      const toStation = String(body.toStation ?? '').trim().toUpperCase();
      const originatingJourneyDate = String(
        body.originatingJourneyDate ?? body.journeyDate ?? '',
      ).trim();
      const boardingDate = String(body.boardingDate ?? originatingJourneyDate).trim();
      const travelClass = String(body.travelClass ?? '').trim().toUpperCase();
      const quota = String(body.quota ?? 'GN').trim().toUpperCase();
      const passengerCount = Number(body.passengerCount ?? 1);
      const mode: DataMode = body.mode === 'demo' ? 'demo' : 'live';

      if (
        !/^\d{5}$/.test(trainNumber) ||
        !fromStation ||
        !toStation ||
        fromStation === toStation ||
        !isValidIsoDate(originatingJourneyDate) ||
        !isValidIsoDate(boardingDate) ||
        !TRAVEL_CLASSES.includes(travelClass as TravelClass) ||
        !QUOTA_OPTIONS.some((q) => q.code === quota) ||
        !Number.isInteger(passengerCount) ||
        passengerCount < 1 ||
        passengerCount > 6
      ) {
        return jsonResponse(
          { error: { code: 'INVALID_REQUEST', message: 'Invalid availability query parameters.' } },
          400,
        );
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
      return jsonResponse(result, result.status === 'API ERROR' ? 503 : 200);
    }

    if (req.method === 'POST' && normalizedPath === '/search/validate') {
      const payload = await req.json();
      const validation = validateTrainSearchRequest(payload);
      return jsonResponse(validation, validation.valid ? 200 : 400);
    }

    if (req.method === 'POST' && normalizedPath === '/search') {
      const payload = await req.json();
      const validation = validateTrainSearchRequest(payload);
      if (!validation.valid) {
        return jsonResponse(
          {
            error: {
              code: 'VALIDATION_FAILED',
              message: 'Please correct the highlighted search fields.',
              issues: validation.issues,
            },
          },
          400,
        );
      }
      const response = await railwayService.executeSearch(validation.normalized);
      return jsonResponse(response);
    }

    return jsonResponse(
      { error: { code: 'ENDPOINT_NOT_FOUND', message: 'Endpoint not found.' } },
      404,
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    const status = message === LIVE_DISCONNECTED_MESSAGE ? 503 : 400;
    return jsonResponse({ error: { code: 'REQUEST_FAILED', message } }, status);
  }
}

export const config = {
  path: '/api/*',
};
