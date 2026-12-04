import assert from 'node:assert/strict';
import test from 'node:test';
import { validateTrainSearchRequest } from './validation';

test('rejects missing mandatory fields and invalid values', () => {
  const result = validateTrainSearchRequest({
    trainNumber: '123',
    journeyDate: '2026-02-30',
    originStation: '',
    destinationStation: '',
    passengerCount: 7,
    preferredClasses: [],
    quota: 'INVALID',
  });

  assert.equal(result.valid, false);
  const fields = new Set(result.issues.map((i) => i.field));
  assert.equal(fields.has('trainNumber'), true);
  assert.equal(fields.has('journeyDate'), true);
  assert.equal(fields.has('originStation'), true);
  assert.equal(fields.has('destinationStation'), true);
  assert.equal(fields.has('passengerCount'), true);
  assert.equal(fields.has('preferredClasses'), true);
  assert.equal(fields.has('quota'), true);
});

test('rejects identical origin and destination stations', () => {
  const result = validateTrainSearchRequest({
    trainNumber: '99001',
    journeyDate: '2026-12-31',
    originStation: 'SMA',
    destinationStation: 'sma',
    passengerCount: 2,
    preferredClasses: ['3A'],
    quota: 'GN',
    mode: 'demo',
  });

  assert.equal(result.valid, false);
  assert.equal(
    result.issues.some((i) => i.field === 'destinationStation'),
    true,
  );
});

test('accepts valid search request and deduplicates preferred classes', () => {
  const result = validateTrainSearchRequest({
    trainNumber: '99001',
    trainName: 'SimuRail Horizon Express',
    journeyDate: '2026-12-31',
    originStation: 'SMA',
    destinationStation: 'SMF',
    passengerCount: 3,
    preferredClasses: ['3A', 'SL', '3A'],
    quota: 'GN',
    mode: 'demo',
    limits: { maxRequests: 500, maxTickets: 3 },
  });

  assert.equal(result.valid, true);
  assert.ok(result.normalized);
  assert.deepEqual(result.normalized.preferredClasses, ['3A', 'SL']);
  // Clamped safely to 120 max
  assert.equal(result.normalized.limits?.maxRequests, 120);
});
