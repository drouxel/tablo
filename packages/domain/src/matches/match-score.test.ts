import { describe, expect, it } from 'vitest';
import {
  countSetsWon,
  determineWinnerSide,
  findMatchScoreViolations,
  formatMatchScoreViolation,
  parseMatchScoreViolation,
  type MatchScoreViolation,
} from './match-score';
import type { SetScore } from './set-score-rules';

const RULES = { setsToWin: 3, pointsPerSet: 11 };

const sets = (...points: [number, number][]): SetScore[] =>
  points.map(([player1Points, player2Points]) => ({ player1Points, player2Points }));

describe('findMatchScoreViolations', () => {
  it('accepts a complete valid score, including a long set', () => {
    expect(findMatchScoreViolations(sets([11, 8], [9, 11], [12, 10], [11, 6]), RULES)).toEqual([]);
    expect(findMatchScoreViolations(sets([11, 0], [11, 0], [11, 0]), RULES)).toEqual([]);
  });

  it('requires at least one set', () => {
    expect(findMatchScoreViolations([], RULES)).toEqual([{ code: 'NO_SETS' }]);
  });

  it('points out the set that lacks the two-point lead', () => {
    expect(findMatchScoreViolations(sets([11, 8], [9, 11], [11, 10]), RULES)).toEqual([
      { code: 'INVALID_SET', setNumber: 3, setViolation: 'TWO_POINT_LEAD_REQUIRED' },
    ]);
  });

  it('points out a set whose winner has not reached the points per set', () => {
    expect(findMatchScoreViolations(sets([9, 7]), RULES)).toEqual([
      { code: 'INVALID_SET', setNumber: 1, setViolation: 'WINNER_BELOW_POINTS_PER_SET' },
    ]);
  });

  it('reports a match that has no winner yet', () => {
    expect(findMatchScoreViolations(sets([11, 8], [9, 11]), RULES)).toEqual([
      { code: 'MATCH_NOT_FINISHED' },
    ]);
  });

  it('does not report an unfinished match on top of an invalid set', () => {
    expect(findMatchScoreViolations(sets([11, 10]), RULES)).toHaveLength(1);
  });

  it('rejects sets played after a player reached the sets to win', () => {
    expect(
      findMatchScoreViolations(sets([11, 1], [11, 2], [11, 3], [11, 4], [5, 11]), RULES),
    ).toEqual([
      { code: 'SETS_AFTER_MATCH_END', setNumber: 4 },
      { code: 'SETS_AFTER_MATCH_END', setNumber: 5 },
    ]);
  });

  it('applies the configured sets to win', () => {
    expect(
      findMatchScoreViolations(sets([11, 4], [11, 6]), { setsToWin: 2, pointsPerSet: 11 }),
    ).toEqual([]);
    expect(
      findMatchScoreViolations(sets([11, 4], [11, 6]), { setsToWin: 3, pointsPerSet: 11 }),
    ).toEqual([{ code: 'MATCH_NOT_FINISHED' }]);
  });
});

describe('countSetsWon and determineWinnerSide', () => {
  it('counts sets and names the winner side', () => {
    const score = sets([11, 8], [9, 11], [11, 6], [11, 9]);

    expect(countSetsWon(score)).toEqual({ player1: 3, player2: 1 });
    expect(determineWinnerSide(score)).toBe(1);
    expect(determineWinnerSide(sets([5, 11], [8, 11], [11, 2], [3, 11]))).toBe(2);
  });

  it('has no winner on equal sets', () => {
    expect(determineWinnerSide(sets([11, 8], [8, 11]))).toBeNull();
  });
});

describe('violation codes', () => {
  it.each<MatchScoreViolation>([
    { code: 'NO_SETS' },
    { code: 'MATCH_NOT_FINISHED' },
    { code: 'SETS_AFTER_MATCH_END', setNumber: 5 },
    { code: 'INVALID_SET', setNumber: 3, setViolation: 'TWO_POINT_LEAD_REQUIRED' },
    { code: 'INVALID_SET', setNumber: 1, setViolation: 'WINNER_BELOW_POINTS_PER_SET' },
    { code: 'INVALID_SET', setNumber: 2, setViolation: 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS' },
  ])('round-trips %j', (violation) => {
    expect(parseMatchScoreViolation(formatMatchScoreViolation(violation))).toEqual(violation);
  });

  it.each([
    '',
    'UNKNOWN',
    'INVALID_SET:x:TWO_POINT_LEAD_REQUIRED',
    'INVALID_SET:2:OTHER',
    'SETS_AFTER_MATCH_END:x',
  ])('rejects the unknown code "%s"', (code) => {
    expect(parseMatchScoreViolation(code)).toBeNull();
  });
});
