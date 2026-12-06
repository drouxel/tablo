import { describe, expect, it } from 'vitest';
import { rankPool } from '../pools/pool-ranking';
import { played, straightSetsWin } from '../pools/test-support/pool-match-builders';
import { computePoolFinalRanking } from './pool-final-ranking';

describe('computePoolFinalRanking', () => {
  it('gives each player a single place in ranking order', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b', 'c'],
      matches: [straightSetsWin('a', 'b'), straightSetsWin('a', 'c'), straightSetsWin('b', 'c')],
    });
    expect(computePoolFinalRanking(ranking)).toEqual([
      { playerId: 'a', places: { from: 1, to: 1 }, isTieUnresolved: false },
      { playerId: 'b', places: { from: 2, to: 2 }, isTieUnresolved: false },
      { playerId: 'c', places: { from: 3, to: 3 }, isTieUnresolved: false },
    ]);
  });

  it('shares the place range of an unresolved tie', () => {
    const ranking = rankPool({
      playerIds: ['a', 'b', 'c', 'd'],
      matches: [
        straightSetsWin('a', 'b'),
        straightSetsWin('b', 'c'),
        straightSetsWin('c', 'a'),
        straightSetsWin('a', 'd'),
        straightSetsWin('b', 'd'),
        straightSetsWin('c', 'd'),
      ],
    });
    const places = computePoolFinalRanking(ranking);

    expect(ranking.unresolvedTies).toHaveLength(1);
    expect(places.map((entry) => [entry.places, entry.isTieUnresolved])).toEqual([
      [{ from: 1, to: 3 }, true],
      [{ from: 1, to: 3 }, true],
      [{ from: 1, to: 3 }, true],
      [{ from: 4, to: 4 }, false],
    ]);
    expect(played).toBeDefined();
  });
});
