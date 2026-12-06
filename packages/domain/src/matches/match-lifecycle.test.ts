import { describe, expect, it } from 'vitest';
import {
  InvalidMatchScoreError,
  InvalidMatchStateTransitionError,
  assignToTable,
  cancelCall,
  completeMatch,
  correctResult,
  declareForfeit,
  moveToTable,
  rejectScore,
  submitScore,
  type MatchLifecycleState,
} from './match-lifecycle';
import type { MatchStatus } from './match-status';
import type { SetScore } from './set-score-rules';

const RULES = { setsToWin: 3, pointsPerSet: 11 };
const WIN_FOR_PLAYER_1: SetScore[] = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 9 },
];
const WIN_FOR_PLAYER_2: SetScore[] = [
  { player1Points: 3, player2Points: 11 },
  { player1Points: 5, player2Points: 11 },
  { player1Points: 11, player2Points: 4 },
  { player1Points: 8, player2Points: 11 },
];

function state(overrides: Partial<MatchLifecycleState> = {}): MatchLifecycleState {
  return {
    status: 'PRET',
    player1Id: 'alice',
    player2Id: 'chloe',
    tableNumber: null,
    sets: null,
    winnerId: null,
    forfeitedPlayerId: null,
    ...overrides,
  };
}

const live = (overrides: Partial<MatchLifecycleState> = {}) =>
  state({ status: 'EN_COURS', tableNumber: 5, ...overrides });

describe('assignToTable', () => {
  it('puts a ready match on the table', () => {
    expect(assignToTable(state(), 5)).toMatchObject({ status: 'EN_COURS', tableNumber: 5 });
  });

  it.each<MatchStatus>(['EN_ATTENTE', 'EN_COURS', 'A_VALIDER', 'TERMINE'])(
    'refuses a match with status %s',
    (status) => {
      expect(() => assignToTable(state({ status }), 5)).toThrow(InvalidMatchStateTransitionError);
    },
  );

  it('refuses a ready match whose opponent is unknown', () => {
    expect(() => assignToTable(state({ player2Id: null }), 5)).toThrow(
      InvalidMatchStateTransitionError,
    );
  });
});

describe('cancelCall and moveToTable', () => {
  it('cancels the call of a match in progress and frees its table', () => {
    expect(cancelCall(live())).toMatchObject({ status: 'PRET', tableNumber: null });
  });

  it('moves a match in progress to another table', () => {
    expect(moveToTable(live(), 7)).toMatchObject({ status: 'EN_COURS', tableNumber: 7 });
  });

  it.each<MatchStatus>(['PRET', 'A_VALIDER', 'TERMINE'])('refuses both on status %s', (status) => {
    expect(() => cancelCall(state({ status }))).toThrow(InvalidMatchStateTransitionError);
    expect(() => moveToTable(state({ status }), 7)).toThrow(InvalidMatchStateTransitionError);
  });
});

describe('submitScore and rejectScore', () => {
  it('moves a valid score to validation and keeps the table', () => {
    expect(submitScore(live(), WIN_FOR_PLAYER_1, RULES)).toMatchObject({
      status: 'A_VALIDER',
      tableNumber: 5,
      sets: WIN_FOR_PLAYER_1,
    });
  });

  it('refuses an invalid score with its violations', () => {
    const attempt = () => submitScore(live(), [{ player1Points: 11, player2Points: 10 }], RULES);

    expect(attempt).toThrow(InvalidMatchScoreError);
    expect(attempt).toThrow(/INVALID_SET/);
  });

  it('refuses a score for a match that is not in progress', () => {
    expect(() => submitScore(state(), WIN_FOR_PLAYER_1, RULES)).toThrow(
      InvalidMatchStateTransitionError,
    );
  });

  it('rejects a submitted score and clears it', () => {
    const submitted = live({ status: 'A_VALIDER', sets: WIN_FOR_PLAYER_1 });

    expect(rejectScore(submitted)).toMatchObject({
      status: 'EN_COURS',
      sets: null,
      tableNumber: 5,
    });
    expect(() => rejectScore(live())).toThrow(InvalidMatchStateTransitionError);
  });
});

describe('completeMatch', () => {
  it('validates the submitted score, names the winner and frees the table', () => {
    const completed = completeMatch(
      live({ status: 'A_VALIDER', sets: WIN_FOR_PLAYER_1 }),
      undefined,
      RULES,
    );

    expect(completed).toMatchObject({
      status: 'TERMINE',
      tableNumber: null,
      winnerId: 'alice',
      sets: WIN_FOR_PLAYER_1,
    });
  });

  it('lets the referee replace the submitted score', () => {
    const completed = completeMatch(
      live({ status: 'A_VALIDER', sets: WIN_FOR_PLAYER_1 }),
      WIN_FOR_PLAYER_2,
      RULES,
    );

    expect(completed).toMatchObject({ winnerId: 'chloe', sets: WIN_FOR_PLAYER_2 });
  });

  it('accepts a score entered directly for a match in progress', () => {
    expect(completeMatch(live(), WIN_FOR_PLAYER_2, RULES)).toMatchObject({
      status: 'TERMINE',
      winnerId: 'chloe',
    });
  });

  it('refuses to complete a match in progress without any score', () => {
    expect(() => completeMatch(live(), undefined, RULES)).toThrow(InvalidMatchScoreError);
  });

  it.each<MatchStatus>(['PRET', 'EN_ATTENTE', 'TERMINE'])('refuses status %s', (status) => {
    expect(() => completeMatch(state({ status }), WIN_FOR_PLAYER_1, RULES)).toThrow(
      InvalidMatchStateTransitionError,
    );
  });
});

describe('declareForfeit', () => {
  it.each<[string, Partial<MatchLifecycleState>]>([
    ['a ready match', {}],
    ['a match in progress', { status: 'EN_COURS', tableNumber: 5 }],
    [
      'a match awaiting validation',
      { status: 'A_VALIDER', tableNumber: 5, sets: WIN_FOR_PLAYER_1 },
    ],
  ])('gives %s to the opponent, clears the score and frees the table', (_label, overrides) => {
    const forfeited = declareForfeit(state(overrides), 'alice');

    expect(forfeited).toMatchObject({
      status: 'TERMINE',
      winnerId: 'chloe',
      forfeitedPlayerId: 'alice',
      tableNumber: null,
      sets: null,
    });
  });

  it('gives the win to player 1 when player 2 forfeits', () => {
    expect(declareForfeit(state(), 'chloe')).toMatchObject({ winnerId: 'alice' });
  });

  it('refuses a player who is not in the match and a finished match', () => {
    expect(() => declareForfeit(state(), 'stranger')).toThrow(InvalidMatchStateTransitionError);
    expect(() => declareForfeit(state({ status: 'TERMINE' }), 'alice')).toThrow(
      InvalidMatchStateTransitionError,
    );
  });
});

describe('correctResult', () => {
  const finished = state({ status: 'TERMINE', sets: WIN_FOR_PLAYER_1, winnerId: 'alice' });

  it('replaces the score and recomputes the winner', () => {
    expect(correctResult(finished, WIN_FOR_PLAYER_2, RULES)).toMatchObject({
      status: 'TERMINE',
      winnerId: 'chloe',
      sets: WIN_FOR_PLAYER_2,
    });
  });

  it('refuses an invalid corrected score', () => {
    expect(() => correctResult(finished, [], RULES)).toThrow(InvalidMatchScoreError);
  });

  it('refuses a match that is not finished and a match won by forfeit', () => {
    expect(() => correctResult(live(), WIN_FOR_PLAYER_1, RULES)).toThrow(
      InvalidMatchStateTransitionError,
    );
    expect(() =>
      correctResult(
        { ...finished, forfeitedPlayerId: 'alice', sets: null },
        WIN_FOR_PLAYER_1,
        RULES,
      ),
    ).toThrow(InvalidMatchStateTransitionError);
  });
});
