import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addCalendarDays,
  getSegmentRunDates,
  isValidIsoDate,
  resolveScheduleStops,
} from './dateRollover';
import type { RawStationStop } from '../types/railway';

test('isValidIsoDate validates real calendar dates and rejects invalid ones', () => {
  assert.equal(isValidIsoDate('2026-12-05'), true);
  assert.equal(isValidIsoDate('2028-02-29'), true); // leap year
  assert.equal(isValidIsoDate('2026-02-29'), false); // non-leap year
  assert.equal(isValidIsoDate('2026-04-31'), false);
  assert.equal(isValidIsoDate('05-12-2026'), false);
});

test('addCalendarDays handles midnight, month-end, leap year, and year-end rollovers', () => {
  assert.equal(addCalendarDays('2026-12-05', 1), '2026-12-06');
  assert.equal(addCalendarDays('2027-01-31', 1), '2027-02-01');
  assert.equal(addCalendarDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addCalendarDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addCalendarDays('2028-02-28', 2), '2028-03-01');
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addCalendarDays('2026-12-31', 2), '2027-01-02');
});

test('overnight train run preserves originatingJourneyDate while rolling station dates across midnight', () => {
  const stops: RawStationStop[] = [
    {
      sequence: 1,
      stationCode: 'STA',
      stationName: 'Station A',
      distanceKm: 0,
      arrivalDayOffset: 0,
      departureDayOffset: 0,
      arrivalTime: null,
      departureTime: '21:00',
      haltMinutes: 0,
    },
    {
      sequence: 2,
      stationCode: 'STB',
      stationName: 'Station B',
      distanceKm: 200,
      arrivalDayOffset: 1,
      departureDayOffset: 1,
      arrivalTime: '01:00',
      departureTime: '01:10',
      haltMinutes: 10,
    },
    {
      sequence: 3,
      stationCode: 'STC',
      stationName: 'Station C',
      distanceKm: 520,
      arrivalDayOffset: 1,
      departureDayOffset: 1,
      arrivalTime: '08:00',
      departureTime: null,
      haltMinutes: 0,
    },
  ];

  const resolved = resolveScheduleStops('2026-12-05', stops);
  assert.equal(resolved[0].departureDate, '2026-12-05');
  assert.equal(resolved[1].arrivalDate, '2026-12-06');
  assert.equal(resolved[1].departureDate, '2026-12-06');
  assert.equal(resolved[2].arrivalDate, '2026-12-06');

  // Critical Logic 6.0 invariant: B -> C still anchors to originatingJourneyDate 2026-12-05
  const segBC = getSegmentRunDates('2026-12-05', resolved[1], resolved[2]);
  assert.equal(segBC.originatingJourneyDate, '2026-12-05');
  assert.equal(segBC.boardingDate, '2026-12-06');
  assert.equal(segBC.alightingDate, '2026-12-06');
  assert.equal(segBC.crossesMidnight, true);
});

test('station halt crossing midnight rolls arrival (Dec 31 23:50) to departure (Jan 1 00:05)', () => {
  const stops: RawStationStop[] = [
    {
      sequence: 1,
      stationCode: 'ORI',
      stationName: 'Origin',
      distanceKm: 0,
      arrivalDayOffset: 0,
      departureDayOffset: 0,
      arrivalTime: null,
      departureTime: '20:30',
      haltMinutes: 0,
    },
    {
      sequence: 2,
      stationCode: 'MID',
      stationName: 'Midnight Halt',
      distanceKm: 190,
      arrivalDayOffset: 0,
      departureDayOffset: 1,
      arrivalTime: '23:50',
      departureTime: '00:05',
      haltMinutes: 15,
    },
  ];

  const resolved = resolveScheduleStops('2026-12-31', stops);
  assert.equal(resolved[1].arrivalDate, '2026-12-31');
  assert.equal(resolved[1].departureDate, '2027-01-01');
});
