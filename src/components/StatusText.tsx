import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import type { AvailabilityStatus } from '../types/railway';

interface StatusTextProps {
  status: AvailabilityStatus;
  verifiedLive: boolean;
  isSimulated: boolean;
  compact?: boolean;
}

/**
 * Semantic availability label obeying Logic 6.0 verification rules:
 * - Only displays bare "CONFIRMED" when verifiedLive === true from a real API response.
 * - Displays "SIMULATED · CONFIRMED" in Demo Mode so simulated results are never confused with live tickets.
 * - Uses crisp semantic typography + icon (no static pill spam, no color-only signaling).
 */
export function StatusText({
  status,
  verifiedLive,
  isSimulated,
  compact = false,
}: StatusTextProps) {
  if (status === 'CONFIRMED') {
    const label = verifiedLive && !isSimulated
      ? 'CONFIRMED'
      : compact
        ? 'SIMULATED CONFIRMED'
        : 'CONFIRMED (SIMULATED)';
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide whitespace-nowrap ${
          verifiedLive && !isSimulated ? 'text-emerald-400' : 'text-sky-300'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (status === 'WAITLIST' || status === 'RAC') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide text-amber-400 whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  if (status === 'UNAVAILABLE') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide text-rose-400 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>UNAVAILABLE</span>
      </span>
    );
  }

  if (status === 'API ERROR') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide text-rose-400 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>API ERROR</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide text-slate-400 whitespace-nowrap">
      <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>NOT CHECKED</span>
    </span>
  );
}
