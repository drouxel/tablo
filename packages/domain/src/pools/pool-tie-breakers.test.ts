import { describe, expect, it } from 'vitest';
import { computePlayerStatistics } from './pool-statistics';
import {
  GLOBAL_TIE_BREAKERS,
  SUB_GROUP_TIE_BREAKERS,
  compareByTieBreakers,
} from './pool-tie-breakers';
import { straightSetsWin } from './test-support/pool-match-builders';

describe('compareByTieBreakers', () => {
  const matches = [straightSetsWin('a', 'b'), straightSetsWin('b', 'c'), straightSetsWin('c', 'a')];
  const playerIds = ['a', 'b', 'c'];
  const statistics = computePlayerStatistics(playerIds, matches);
  const context = { subGroupStatistics: statistics, poolStatistics: statistics };

  it('returns zero when no tie-breaker separates the players', () => {
    expect(compareByTieBreakers(SUB_GROUP_TIE_BREAKERS, 'a', 'b', context)).toBe(0);
    expect(compareByTieBreakers(GLOBAL_TIE_BREAKERS, 'a', 'b', context)).toBe(0);
  });

  it('returns the result of the first tie-breaker that separates the players', () => {
    const decisiveStatistics = computePlayerStatistics(playerIds, [straightSetsWin('a', 'b')]);

    const comparison = compareByTieBreakers(SUB_GROUP_TIE_BREAKERS, 'a', 'b', {
      subGroupStatistics: decisiveStatistics,
      poolStatistics: decisiveStatistics,
    });

    expect(comparison).toBeGreaterThan(0);
  });

  it('fails when a player has no statistics', () => {
    expect(() => compareByTieBreakers(SUB_GROUP_TIE_BREAKERS, 'a', 'stranger', context)).toThrow(
      /stranger/,
    );
  });
});
