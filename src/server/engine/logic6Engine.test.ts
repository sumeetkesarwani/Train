import assert from 'node:assert/strict';
import test from 'node:test';
import { SimulatedDemoAdapter } from '../providers/SimulatedDemoAdapter';
import { runLogic6Search } from './logic6Engine';
import type { TrainSearchRequest } from '../../types/railway';

const demoAdapter = new SimulatedDemoAdapter();

async function runDemo(req: TrainSearchRequest) {
  const schedule = await demoAdapter.getTrainSchedule(
    req.trainNumber,
    req.journeyDate,
    5000,
  );
  return runLogic6Search({
    request: req,
    schedule,
    apiConnected: false,
    fetcher: {
      fetchAvailability: async (query) => ({
        result: await demoAdapter.getSeatAvailability(query, 5000),
        fromCache: false,
      }),
    },
  });
}

test('Stage 1 direct confirmed returns immediately and skips Stage 2', async () => {
  const res = await runDemo({
    trainNumber: '99003',
    journeyDate: '2026-12-18',
    originStation: 'CSA',
    destinationStation: 'CSD',
    passengerCount: 2,
    preferredClasses: ['CC', 'EC', '2S'],
    quota: 'GN',
    mode: 'demo',
  });

  assert.ok(res.bestCombination);
  assert.equal(res.bestCombination.stage, 'STAGE_1_DIRECT');
  assert.equal(res.bestCombination.tickets.length, 1);
  assert.equal(res.bestCombination.tickets[0].travelClass, 'CC');
  assert.equal(res.metrics.stage2Triggered, false);
  assert.equal(res.stage2Combinations.length, 0);
  // Demo data must NEVER claim live verification
  assert.equal(res.isSimulated, true);
  assert.equal(res.verifiedLive, false);
});

test('Stage 1 ranks exact connection (0 overlap) above cheaper overlap (cost irrelevant) and rejects uncovered gaps', async () => {
  const res = await runDemo({
    trainNumber: '99001',
    journeyDate: '2026-12-31',
    originStation: 'SMA',
    destinationStation: 'SMF',
    passengerCount: 3,
    preferredClasses: ['3A', 'SL', '2A'],
    quota: 'GN',
    mode: 'demo',
    limits: { maxRequests: 60, maxTickets: 3, allowStage2Extended: true },
  });

  assert.ok(res.bestCombination);
  assert.equal(res.bestCombination.stage, 'STAGE_1_SPLIT');
  assert.equal(res.bestCombination.tickets.length, 2);
  // Best combination must be exact connection SMA->SMD + SMD->SMF in 3A (0 overlap, even though SL overlap is cheaper!)
  assert.equal(res.bestCombination.tickets[0].fromStationCode, 'SMA');
  assert.equal(res.bestCombination.tickets[0].toStationCode, 'SMD');
  assert.equal(res.bestCombination.tickets[1].fromStationCode, 'SMD');
  assert.equal(res.bestCombination.tickets[1].toStationCode, 'SMF');
  assert.equal(res.bestCombination.continuity.overlapStationsTotal, 0);

  // Verify overnight Dec 31 -> Jan 1 run date preservation on Ticket 2 (SMD -> SMF)
  assert.equal(res.bestCombination.tickets[1].originatingJourneyDate, '2026-12-31');
  assert.equal(res.bestCombination.tickets[1].boardingDate, '2027-01-01');

  // Verify cheaper overlapping 2-ticket split exists as a lower-ranked alternative
  const overlapAlt = res.stage1Combinations.find(
    (c) =>
      c.tickets.length === 2 &&
      c.continuity.overlapStationsTotal > 0 &&
      (c.totalFareInr ?? Infinity) < (res.bestCombination?.totalFareInr ?? 0),
  );
  assert.ok(overlapAlt, 'Expected cheaper overlapping 2-ticket alternative to be evaluated');
  assert.ok(overlapAlt.rank > res.bestCombination.rank);

  // Verify gap combinations were rejected (SMA->SMB + SMD->SMF leaves SMB->SMD uncovered)
  assert.ok(res.metrics.rejectedGapsCount > 0);
  assert.equal(
    res.stage1Combinations.every((c) => !c.continuity.hasUncoveredGap),
    true,
  );

  // Stage 2 must NOT run when Stage 1 succeeded
  assert.equal(res.metrics.stage2Triggered, false);
});

test('Stage 2 beyond destination C triggers only after Stage 1 fails and attaches legal warning', async () => {
  const res = await runDemo({
    trainNumber: '99002',
    journeyDate: '2027-01-31',
    originStation: 'DTA',
    destinationStation: 'DTD',
    passengerCount: 2,
    preferredClasses: ['3A', '2A'],
    quota: 'GN',
    mode: 'demo',
    limits: { maxRequests: 60, maxTickets: 3, allowStage2Extended: true },
  });

  assert.equal(res.stage1Combinations.length, 0);
  assert.equal(res.metrics.stage2Triggered, true);
  assert.ok(res.stage2Combinations.length > 0);
  assert.ok(res.bestCombination);
  assert.equal(res.bestCombination.stage, 'STAGE_2_EXTENDED');
  // Shortest extended direct ticket DTA->DTF (1 ticket, 2 stops past DTD) beats DTA->DTG (3 stops past DTD) and 2-ticket extended splits
  assert.equal(res.bestCombination.tickets.length, 1);
  assert.equal(res.bestCombination.extendedBeyondStationCode, 'DTF');
  assert.equal(
    res.bestCombination.continuity.legalWarnings.some((w) =>
      w.includes('does NOT automatically authorize'),
    ),
    true,
  );

  // Verify Jan 31 -> Feb 1 month-end rollover on overnight stops
  assert.ok(res.train);
  const dtbStop = res.train.fullRoute.find((s) => s.stationCode === 'DTB');
  assert.equal(dtbStop?.arrivalDate, '2027-01-31');
  assert.equal(dtbStop?.departureDate, '2027-02-01');
});

test('Never confirms when confirmedSeatsAvailable is less than passengerCount', async () => {
  // On 99002, DTA->DTF 3A has 4 seats. Requesting 5 passengers must NOT confirm DTA->DTF!
  const res = await runDemo({
    trainNumber: '99002',
    journeyDate: '2027-01-31',
    originStation: 'DTA',
    destinationStation: 'DTD',
    passengerCount: 5,
    preferredClasses: ['3A'],
    quota: 'GN',
    mode: 'demo',
    limits: { maxRequests: 60, maxTickets: 2, allowStage2Extended: true },
  });

  // DTA->DTF (4 seats) cannot satisfy 5 passengers; DTA->DTG has 9 seats so it succeeds for 5 passengers
  assert.ok(res.bestCombination);
  assert.equal(res.bestCombination.extendedBeyondStationCode, 'DTG');
  assert.equal(res.bestCombination.tickets[0].passengerBreakdown.length, 5);
  assert.equal(
    res.bestCombination.tickets[0].passengerBreakdown.every(
      (p) => p.status === 'CONFIRMED',
    ),
    true,
  );
});
