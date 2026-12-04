import type {
  ApiConnectionStatus,
  DemoTrainPreset,
  TrainSearchRequest,
  TrainSearchResponse,
  ValidationResult,
} from '../types/railway';

export interface ConnectionTestResponse {
  testResult: {
    ok: boolean;
    statusLabel: 'NOT CONNECTED' | 'CONNECTED' | 'ERROR';
    message: string;
    latencyMs: number;
    testedAt: string;
  };
  connectionStatus: ApiConnectionStatus;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ??
      `Request failed with HTTP ${res.status}`;
    const err = new Error(errMsg) as Error & { details?: unknown; status?: number };
    err.details = data;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchConnectionStatus(): Promise<ApiConnectionStatus> {
  const res = await fetch('/api/connection/status', {
    headers: { Accept: 'application/json' },
  });
  return parseJson<ApiConnectionStatus>(res);
}

export async function testApiConnection(): Promise<ConnectionTestResponse> {
  const res = await fetch('/api/connection/test', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  });
  return parseJson<ConnectionTestResponse>(res);
}

export async function fetchDemoPresets(): Promise<{
  isSimulated: boolean;
  disclaimer: string;
  presets: DemoTrainPreset[];
}> {
  const res = await fetch('/api/demo/trains', {
    headers: { Accept: 'application/json' },
  });
  return parseJson(res);
}

export async function validateSearchOnServer(
  request: Partial<TrainSearchRequest>,
): Promise<ValidationResult> {
  const res = await fetch('/api/search/validate', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return (await res.json()) as ValidationResult;
}

export async function executeTrainSearch(
  request: TrainSearchRequest,
): Promise<TrainSearchResponse> {
  const res = await fetch('/api/search', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return parseJson<TrainSearchResponse>(res);
}
