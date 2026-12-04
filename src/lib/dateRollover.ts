import type { RawStationStop, ResolvedStationStop } from '../types/railway';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Validates strict calendar YYYY-MM-DD dates (rejecting impossible dates like 2026-02-30).
 */
export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Pure UTC calendar day addition that safely handles midnight, month-end,
 * leap-year February, and year-end rollovers without local timezone drift.
 */
export function addCalendarDays(isoDate: string, dayOffset: number): string {
  if (!isValidIsoDate(isoDate)) {
    throw new Error(`Invalid originating journey date: "${isoDate}"`);
  }
  if (!Number.isInteger(dayOffset) || dayOffset < 0 || dayOffset > 14) {
    throw new Error(`Invalid day offset: ${dayOffset}`);
  }

  const [yStr, mStr, dStr] = isoDate.split('-');
  const utc = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr) + dayOffset));
  const y = String(utc.getUTCFullYear()).padStart(4, '0');
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO YYYY-MM-DD date as readable "05 Dec 2026 (Sat)".
 */
export function formatDisplayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  const [yStr, mStr, dStr] = isoDate.split('-');
  const utc = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  const day = String(utc.getUTCDate()).padStart(2, '0');
  const mon = SHORT_MONTHS[utc.getUTCMonth()];
  const yr = utc.getUTCFullYear();
  const wk = SHORT_WEEKDAYS[utc.getUTCDay()];
  return `${day} ${mon} ${yr} (${wk})`;
}

/**
 * Formats an ISO YYYY-MM-DD date compactly as "05 Dec 2026".
 */
export function formatCompactDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  const [yStr, mStr, dStr] = isoDate.split('-');
  const utc = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  const day = String(utc.getUTCDate()).padStart(2, '0');
  const mon = SHORT_MONTHS[utc.getUTCMonth()];
  const yr = utc.getUTCFullYear();
  return `${day} ${mon} ${yr}`;
}

/**
 * Formats 24-hour "21:00" as "21:00 (9:00 PM)" or "01:00" as "01:00 (1:00 AM)".
 */
export function formatTime24With12(time24: string | null): string {
  if (!time24) {
    return '—';
  }
  const match = TIME_24H_REGEX.exec(time24);
  if (!match) {
    return time24;
  }
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${time24} (${hour12}:${minute} ${period})`;
}

/**
 * Resolves exact calendar dates and human-readable timestamps for every stop
 * along a train run given the train's originating departure date.
 *
 * Critical overnight invariant:
 * - Every stop's arrivalDate and departureDate are anchored to `originatingJourneyDate`
 *   using its exact `arrivalDayOffset` and `departureDayOffset`.
 * - If a train arrives at Station B at 23:50 (Day 0) and departs at 00:05 (Day 1),
 *   arrivalDate is Day 0 and departureDate rolls cleanly to Day 1 (handling month/year end).
 */
export function resolveScheduleStops(
  originatingJourneyDate: string,
  rawStops: RawStationStop[],
): ResolvedStationStop[] {
  if (!isValidIsoDate(originatingJourneyDate)) {
    throw new Error(`Cannot resolve schedule: invalid originatingJourneyDate "${originatingJourneyDate}"`);
  }

  return rawStops.map((stop) => {
    const arrivalDate = stop.arrivalTime
      ? addCalendarDays(originatingJourneyDate, stop.arrivalDayOffset)
      : null;
    const departureDate = stop.departureTime
      ? addCalendarDays(originatingJourneyDate, stop.departureDayOffset)
      : null;

    const arrivalDisplay =
      arrivalDate && stop.arrivalTime
        ? `${formatCompactDate(arrivalDate)} · ${stop.arrivalTime}`
        : 'Origin';

    const departureDisplay =
      departureDate && stop.departureTime
        ? `${formatCompactDate(departureDate)} · ${stop.departureTime}`
        : 'Terminus';

    return {
      ...stop,
      arrivalDate,
      departureDate,
      arrivalDisplay,
      departureDisplay,
      dayNumber: Math.max(stop.arrivalDayOffset, stop.departureDayOffset) + 1,
    };
  });
}

/**
 * Computes the exact boarding date at an intermediate stop while preserving
 * the train's originating journey date for the same train run.
 */
export function getSegmentRunDates(
  originatingJourneyDate: string,
  fromStop: ResolvedStationStop,
  toStop: ResolvedStationStop,
): {
  originatingJourneyDate: string;
  boardingDate: string;
  boardingTime: string;
  alightingDate: string;
  alightingTime: string;
  crossesMidnight: boolean;
} {
  const boardingDate =
    fromStop.departureDate ??
    fromStop.arrivalDate ??
    addCalendarDays(originatingJourneyDate, fromStop.departureDayOffset);
  const boardingTime = fromStop.departureTime ?? fromStop.arrivalTime ?? '00:00';

  const alightingDate =
    toStop.arrivalDate ??
    toStop.departureDate ??
    addCalendarDays(originatingJourneyDate, toStop.arrivalDayOffset);
  const alightingTime = toStop.arrivalTime ?? toStop.departureTime ?? '00:00';

  return {
    originatingJourneyDate,
    boardingDate,
    boardingTime,
    alightingDate,
    alightingTime,
    crossesMidnight: boardingDate !== alightingDate || boardingDate !== originatingJourneyDate,
  };
}
