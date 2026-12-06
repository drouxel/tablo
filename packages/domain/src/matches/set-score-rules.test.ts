import { describe, expect, it } from 'vitest';
import { findSetScoreViolation } from './set-score-rules';

describe('findSetScoreViolation', () => {
  it.each([
    [11, 8],
    [8, 11],
    [12, 10],
    [15, 13],
    [11, 0],
  ])('accepts the set score %i-%i played to 11 points', (player1Points, player2Points) => {
    expect(findSetScoreViolation({ player1Points, player2Points }, 11)).toBeNull();
  });

  it.each([
    [11, 10],
    [10, 11],
    [12, 11],
  ])('requires a two-point lead for %i-%i', (player1Points, player2Points) => {
    expect(findSetScoreViolation({ player1Points, player2Points }, 11)).toBe(
      'TWO_POINT_LEAD_REQUIRED',
    );
  });

  it('rejects a set whose winner has not reached the points per set', () => {
    expect(findSetScoreViolation({ player1Points: 9, player2Points: 7 }, 11)).toBe(
      'WINNER_BELOW_POINTS_PER_SET',
    );
  });

  it('applies the configured points per set', () => {
    expect(findSetScoreViolation({ player1Points: 11, player2Points: 5 }, 15)).toBe(
      'WINNER_BELOW_POINTS_PER_SET',
    );
    expect(findSetScoreViolation({ player1Points: 21, player2Points: 19 }, 21)).toBeNull();
  });

  it.each([
    [-1, 11],
    [11, 8.5],
    [Number.NaN, 11],
  ])('rejects the non natural points %s-%s', (player1Points, player2Points) => {
    expect(findSetScoreViolation({ player1Points, player2Points }, 11)).toBe(
      'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS',
    );
  });
});
