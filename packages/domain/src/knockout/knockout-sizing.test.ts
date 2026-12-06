import { describe, expect, it } from 'vitest';
import {
  InvalidKnockoutEntrantCountError,
  computeKnockoutSizing,
  standardSeedOrder,
} from './knockout-sizing';

describe('computeKnockoutSizing', () => {
  it.each([
    [1, 1, 0, 1],
    [2, 2, 0, 2],
    [3, 2, 1, 1],
    [5, 4, 1, 3],
    [8, 8, 0, 8],
    [11, 8, 3, 5],
    [12, 8, 4, 4],
    [15, 8, 7, 1],
    [33, 32, 1, 31],
  ])('sizes %i entrants', (entrantCount, bracketSize, barrageCount, exemptCount) => {
    expect(computeKnockoutSizing(entrantCount)).toEqual({
      entrantCount,
      bracketSize,
      barrageCount,
      exemptCount,
    });
  });

  it.each([0, -3, 2.5])('rejects %s entrants', (entrantCount) => {
    expect(() => computeKnockoutSizing(entrantCount)).toThrow(InvalidKnockoutEntrantCountError);
  });
});

describe('standardSeedOrder', () => {
  it('places seeds so that the top seeds meet as late as possible', () => {
    expect(standardSeedOrder(2)).toEqual([1, 2]);
    expect(standardSeedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(standardSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
});
