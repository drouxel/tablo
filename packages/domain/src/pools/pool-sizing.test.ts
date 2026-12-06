import { describe, expect, it } from 'vitest';
import { computePoolSizes } from './pool-sizing';

describe('computePoolSizes', () => {
  it.each([
    [10, 3, [4, 3, 3]],
    [9, 3, [3, 3, 3]],
    [11, 3, [4, 4, 3]],
    [8, 3, [4, 4]],
    [7, 3, [4, 3]],
    [14, 3, [4, 4, 3, 3]],
    [3, 3, [3]],
    [4, 3, [4]],
    [12, 4, [4, 4, 4]],
    [13, 4, [4, 3, 3, 3]],
    [14, 4, [4, 4, 3, 3]],
    [15, 4, [4, 4, 4, 3]],
    [9, 4, [3, 3, 3]],
    [6, 4, [3, 3]],
    [7, 4, [4, 3]],
  ] as const)('splits %i players with a target of %i into %j', (playerCount, target, expected) => {
    expect(computePoolSizes(playerCount, target)).toEqual(expected);
  });

  it.each([0, 1, 2, 5])('finds no valid distribution for %i players', (playerCount) => {
    expect(computePoolSizes(playerCount, 3)).toBeNull();
    expect(computePoolSizes(playerCount, 4)).toBeNull();
  });

  it('never produces a pool of 2 or fewer, nor of 5 or more, for 3 to 64 players', () => {
    for (let playerCount = 6; playerCount <= 64; playerCount += 1) {
      for (const target of [3, 4] as const) {
        const poolSizes = computePoolSizes(playerCount, target);
        expect(poolSizes).not.toBeNull();
        expect(poolSizes?.reduce((total, size) => total + size, 0)).toBe(playerCount);
        expect(poolSizes?.every((size) => size >= 3 && size <= 4)).toBe(true);
      }
    }
  });
});
