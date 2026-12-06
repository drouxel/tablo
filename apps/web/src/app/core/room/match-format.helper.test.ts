import type { RoomMatch } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import {
  abbreviateDisplayName,
  describeMatchOrigin,
  describeRest,
  findWinnerName,
  firstNameOf,
  formatClockTime,
  formatElapsedTime,
  formatPoolLabel,
  formatSetPoints,
  formatSetsScore,
  formatSynchronizationAge,
  listMatchSets,
} from './match-format.helper';

const NOW = new Date('2026-11-28T15:00:00.000Z');

function buildMatch(overrides: Partial<RoomMatch> = {}): RoomMatch {
  return {
    matchId: 'm1',
    bracketId: 'b1',
    bracketName: 'Seniors M',
    poolName: 'B',
    position: 1,
    status: 'TERMINE',
    tableNumber: null,
    setsToWin: 3,
    pointsPerSet: 11,
    player1: { id: 'p1', displayName: 'Lucas Martin' },
    player2: { id: 'p2', displayName: 'Hugo Bernard' },
    sets: null,
    startedAt: null,
    submittedAt: null,
    finishedAt: null,
    winnerId: null,
    forfeitedPlayerId: null,
    ...overrides,
  };
}

describe('score formatting', () => {
  const sets = [
    { player1Points: 11, player2Points: 7 },
    { player1Points: 9, player2Points: 11 },
    { player1Points: 11, player2Points: 6 },
    { player1Points: 11, player2Points: 8 },
  ];

  it('writes the score in sets with an en dash', () => {
    expect(formatSetsScore(sets)).toBe('3 – 1');
    expect(formatSetsScore([])).toBe('0 – 0');
  });

  it('writes the points of each set', () => {
    expect(formatSetPoints(sets)).toBe('11-7 · 9-11 · 11-6 · 11-8');
  });

  it('lists the sets of a match, none before any score', () => {
    expect(listMatchSets(buildMatch())).toEqual([]);
    expect(listMatchSets(buildMatch({ sets }))).toBe(sets);
  });
});

describe('player names', () => {
  it('abbreviates the first name', () => {
    expect(abbreviateDisplayName('Lucas Martin')).toBe('L. Martin');
    expect(abbreviateDisplayName('  marie  Le Gall ')).toBe('M. Le Gall');
    expect(abbreviateDisplayName('Cher')).toBe('Cher');
  });

  it('keeps the first word as first name', () => {
    expect(firstNameOf('Lucas Martin')).toBe('Lucas');
    expect(firstNameOf('')).toBe('');
  });

  it('finds the winner of a finished match', () => {
    expect(findWinnerName(buildMatch({ winnerId: 'p2' }))).toBe('Hugo Bernard');
    expect(findWinnerName(buildMatch())).toBeNull();
  });
});

describe('match origin', () => {
  it('prefixes the pool', () => {
    expect(formatPoolLabel('F')).toBe('Poule F');
    expect(formatPoolLabel('Poule F')).toBe('Poule F');
  });

  it('writes the pool before the bracket', () => {
    expect(describeMatchOrigin('Seniors M', 'F')).toBe('Poule F · Seniors M');
    expect(describeMatchOrigin('Seniors M', null)).toBe('Seniors M');
  });
});

describe('time formatting', () => {
  it('writes the clock time in the given time zone', () => {
    expect(formatClockTime('2026-11-28T14:41:00.000Z', 'UTC')).toBe('14:41');
    expect(formatClockTime('2026-11-28T14:41:00.000Z', 'Asia/Tokyo')).toBe('23:41');
    expect(formatClockTime('2026-11-28T14:41:00.000Z')).toMatch(/^\d{2}:\d{2}$/);
  });

  it.each([
    ['2026-11-28T14:59:30.000Z', "moins d'une minute"],
    ['2026-11-28T14:48:00.000Z', '12 min'],
    ['2026-11-28T14:00:00.000Z', '1 h 00'],
    ['2026-11-28T13:55:00.000Z', '1 h 05'],
    ['2026-11-28T15:30:00.000Z', "moins d'une minute"],
  ])('writes the time elapsed since %s', (from, expected) => {
    expect(formatElapsedTime(from, NOW)).toBe(expected);
  });

  it('describes the rest of a player', () => {
    expect(describeRest('2026-11-28T14:48:00.000Z', NOW)).toBe('repos 12 min');
    expect(describeRest(null, NOW)).toBe("n'a pas encore joué");
  });

  it.each([
    [new Date('2026-11-28T14:59:56.000Z'), 'synchronisé il y a 4 s'],
    [new Date('2026-11-28T14:57:00.000Z'), 'synchronisé il y a 3 min'],
    [new Date('2026-11-28T12:00:00.000Z'), 'synchronisé il y a 3 h'],
    [new Date('2026-11-28T15:00:05.000Z'), 'synchronisé il y a 0 s'],
  ])('writes the age of the synchronisation at %s', (lastAt, expected) => {
    expect(formatSynchronizationAge(lastAt, NOW)).toBe(expected);
  });

  it('writes nothing before the first synchronisation', () => {
    expect(formatSynchronizationAge(null, NOW)).toBeNull();
  });
});
