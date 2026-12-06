import { LIVE_RECENT_CALL_DURATION_MILLISECONDS } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildFakeLiveMatch, buildFakeLiveTable } from './fake-live-api.test-support';
import {
  computeNextHighlightExpiryDelay,
  computeServerClockOffset,
  findRecentCallMatchIds,
  isRecentCall,
} from './live-recency.helper';

const SERVER_NOW = Date.parse('2026-11-28T14:41:00.000Z');
const ONE_MINUTE = 60_000;

function matchStartedAgo(
  milliseconds: number,
  overrides: Parameters<typeof buildFakeLiveMatch>[0] = {},
) {
  return buildFakeLiveMatch({
    startedAt: new Date(SERVER_NOW - milliseconds).toISOString(),
    ...overrides,
  });
}

describe('computeServerClockOffset', () => {
  it('is positive when the server is ahead of the client', () => {
    expect(computeServerClockOffset('2026-11-28T14:41:00.000Z', SERVER_NOW - 5_000)).toBe(5_000);
  });

  it('is negative when the server is behind the client', () => {
    expect(computeServerClockOffset('2026-11-28T14:41:00.000Z', SERVER_NOW + 90_000)).toBe(-90_000);
  });
});

describe('isRecentCall', () => {
  it('highlights a match started less than two minutes ago', () => {
    expect(isRecentCall(matchStartedAgo(ONE_MINUTE), SERVER_NOW)).toBe(true);
  });

  it('stops highlighting exactly at the end of the duration', () => {
    const justInside = matchStartedAgo(LIVE_RECENT_CALL_DURATION_MILLISECONDS - 1);
    const atLimit = matchStartedAgo(LIVE_RECENT_CALL_DURATION_MILLISECONDS);

    expect(isRecentCall(justInside, SERVER_NOW)).toBe(true);
    expect(isRecentCall(atLimit, SERVER_NOW)).toBe(false);
  });

  it('ignores matches without a start time or that are waiting for validation', () => {
    expect(isRecentCall(buildFakeLiveMatch({ startedAt: null }), SERVER_NOW)).toBe(false);
    expect(isRecentCall(matchStartedAgo(1_000, { status: 'A_VALIDER' }), SERVER_NOW)).toBe(false);
  });
});

describe('findRecentCallMatchIds', () => {
  it('lists only the recent matches of the tables', () => {
    const recent = matchStartedAgo(10_000, { matchId: 'recent' });
    const old = matchStartedAgo(10 * ONE_MINUTE, { matchId: 'old' });
    const tables = [
      buildFakeLiveTable(1, recent),
      buildFakeLiveTable(2, old),
      buildFakeLiveTable(3),
    ];

    expect([...findRecentCallMatchIds(tables, SERVER_NOW)]).toEqual(['recent']);
  });
});

describe('computeNextHighlightExpiryDelay', () => {
  it('returns the time left of the oldest highlighted match', () => {
    const tables = [
      buildFakeLiveTable(1, matchStartedAgo(30_000, { matchId: 'a' })),
      buildFakeLiveTable(2, matchStartedAgo(100_000, { matchId: 'b' })),
    ];

    expect(computeNextHighlightExpiryDelay(tables, SERVER_NOW)).toBe(
      LIVE_RECENT_CALL_DURATION_MILLISECONDS - 100_000,
    );
  });

  it('returns null when nothing is highlighted', () => {
    expect(computeNextHighlightExpiryDelay([buildFakeLiveTable(1)], SERVER_NOW)).toBeNull();
  });
});
