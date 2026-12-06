import { describe, expect, it } from 'vitest';
import { buildFakeLiveBracket, buildFakeLiveMatch } from './fake-live-api.test-support';
import {
  computeBracketProgressPercent,
  countMatchSets,
  describeLiveBracketStatus,
  describeMatchOrigin,
  formatLiveUpdateTime,
  formatMatchSetScore,
  formatSetDifference,
} from './live-presentation.helper';

const THREE_SETS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 6 },
];

describe('describeLiveBracketStatus', () => {
  it('labels a draft as registrations and an active bracket as in progress', () => {
    expect(describeLiveBracketStatus('BROUILLON').label).toBe('Inscriptions');
    expect(describeLiveBracketStatus('ACTIF').label).toBe('En cours');
  });
});

describe('computeBracketProgressPercent', () => {
  it('rounds the share of played matches', () => {
    expect(
      computeBracketProgressPercent(
        buildFakeLiveBracket({ playedMatchCount: 1, totalMatchCount: 3 }),
      ),
    ).toBe(33);
  });

  it('is zero for a bracket without matches', () => {
    expect(
      computeBracketProgressPercent(
        buildFakeLiveBracket({ playedMatchCount: 0, totalMatchCount: 0 }),
      ),
    ).toBe(0);
  });
});

describe('formatSetDifference', () => {
  it.each([
    [6, 2, '+4'],
    [2, 6, '\u22124'],
    [3, 3, '0'],
  ])('shows %s won and %s lost as %s', (setsWon, setsLost, expected) => {
    expect(formatSetDifference({ setsWon, setsLost })).toBe(expected);
  });
});

describe('match scores', () => {
  it('counts the sets won by each player', () => {
    expect(countMatchSets(buildFakeLiveMatch({ sets: THREE_SETS }))).toEqual({
      player1: 2,
      player2: 1,
    });
    expect(countMatchSets(buildFakeLiveMatch({ sets: null }))).toBeNull();
  });

  it('shows a score only for finished matches', () => {
    expect(formatMatchSetScore(buildFakeLiveMatch({ status: 'TERMINE', sets: THREE_SETS }))).toBe(
      '2 – 1',
    );
    expect(
      formatMatchSetScore(buildFakeLiveMatch({ status: 'A_VALIDER', sets: THREE_SETS })),
    ).toBeNull();
    expect(formatMatchSetScore(buildFakeLiveMatch({ status: 'TERMINE', sets: null }))).toBeNull();
  });
});

describe('describeMatchOrigin', () => {
  it('names the pool and the bracket, or the bracket alone', () => {
    expect(describeMatchOrigin({ poolName: 'Poule A', bracketName: 'Tableau A' })).toBe(
      'Poule A · Tableau A',
    );
    expect(describeMatchOrigin({ poolName: null, bracketName: 'Tableau A' })).toBe('Tableau A');
  });
});

describe('formatLiveUpdateTime', () => {
  it('formats the local hour and minute', () => {
    const instant = new Date(2026, 10, 28, 9, 5, 30);

    expect(formatLiveUpdateTime(instant.toISOString())).toBe('09:05');
  });
});
