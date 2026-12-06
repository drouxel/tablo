import {
  InvalidMatchScoreError,
  InvalidMatchStateTransitionError,
  type SetScore,
} from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import {
  MatchNotFoundError,
  PlayerBusyError,
  ScoreEntryDisabledError,
  TableNotFoundError,
  TableNotFreeError,
} from '../errors';
import {
  createCompetitionContext,
  startBracketWithPlayers,
  type CompetitionContext,
} from '../testing/competition-context';
import {
  assignMatchToTable,
  cancelMatchCall,
  correctMatchResult,
  declareMatchForfeit,
  moveMatchToTable,
  rejectMatchScore,
  submitMatchScore,
  validateMatch,
} from './match-commands';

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

async function startedPool(scoreEntryMode?: 'PAPER_SHEET') {
  const context = await createCompetitionContext({ kind: 'UNLIMITED' }, scoreEntryMode);
  const started = await startBracketWithPlayers(context, 3);
  return { context, ...started, firstMatch: started.matches[0]! };
}

const assign = (context: CompetitionContext, matchId: string, tableNumber: number) =>
  assignMatchToTable(context.dependencies, context.tournamentId, matchId, tableNumber);

const submit = (context: CompetitionContext, matchId: string, sets: SetScore[]) =>
  submitMatchScore(context.dependencies, context.tournamentId, matchId, sets);

async function tableStatus(context: CompetitionContext, tableNumber: number) {
  return (await context.repositories.tables.find(context.tournamentId, tableNumber))?.status;
}

describe('assignMatchToTable', () => {
  it('puts the match on the table, occupies it and notifies', async () => {
    const { context, firstMatch } = await startedPool();

    const view = await assign(context, firstMatch.id, 2);

    expect(view).toMatchObject({
      status: 'EN_COURS',
      tableNumber: 2,
      poolName: 'Poule A',
      bracketName: 'Seniors M',
      startedAt: new Date('2026-11-28T10:00:00.000Z'),
    });
    expect(view.player1.displayName).toMatch(/^Prenom\d+ Nom\d+$/);
    await expect(tableStatus(context, 2)).resolves.toBe('OCCUPEE');
    expect(context.eventBus.typesOf('PUBLIC')).toEqual(['table-changed', 'match-changed']);
    expect(context.eventBus.typesOf('ADMIN')).toEqual(['room-changed']);
    expect(context.competition.journal.entries).toMatchObject([
      { type: 'MatchStatusChanged', payload: { from: 'PRET', to: 'EN_COURS', tableNumber: 2 } },
    ]);
  });

  it('refuses an unknown table and an occupied table', async () => {
    const { context, matches } = await startedPool();
    await assign(context, matches[0]!.id, 1);

    await expect(assign(context, matches[1]!.id, 99)).rejects.toThrow(TableNotFoundError);
    await expect(assign(context, matches[2]!.id, 1)).rejects.toThrow(TableNotFreeError);
  });

  it('refuses a match whose player is already on another table and keeps the table free', async () => {
    const { context, matches } = await startedPool();
    const [first, second] = matches;
    await assign(context, first!.id, 1);

    const rejection = assign(context, second!.id, 2);

    await expect(rejection).rejects.toThrow(PlayerBusyError);
    await expect(rejection).rejects.toMatchObject({
      busyPlayers: [{ tableNumber: 1 }],
    });
    await expect(tableStatus(context, 2)).resolves.toBe('LIBRE');
  });

  it('refuses a match that is not ready and an unknown match', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);

    await expect(assign(context, firstMatch.id, 2)).rejects.toThrow(
      InvalidMatchStateTransitionError,
    );
    await expect(assign(context, 'unknown', 2)).rejects.toThrow(MatchNotFoundError);
  });
});

describe('cancelMatchCall and moveMatchToTable', () => {
  it('cancels the call, frees the table and makes the match ready again', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);

    const view = await cancelMatchCall(context.dependencies, context.tournamentId, firstMatch.id);

    expect(view).toMatchObject({ status: 'PRET', tableNumber: null, startedAt: null });
    await expect(tableStatus(context, 1)).resolves.toBe('LIBRE');
  });

  it('moves the match to a free table and frees the previous one', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);

    const view = await moveMatchToTable(
      context.dependencies,
      context.tournamentId,
      firstMatch.id,
      2,
    );

    expect(view.tableNumber).toBe(2);
    await expect(tableStatus(context, 1)).resolves.toBe('LIBRE');
    await expect(tableStatus(context, 2)).resolves.toBe('OCCUPEE');
    expect(
      context.eventBus.published.filter((event) => event.type === 'table-changed'),
    ).toHaveLength(3);
  });

  it('refuses to move to an occupied table, including its own', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);

    await expect(
      moveMatchToTable(context.dependencies, context.tournamentId, firstMatch.id, 1),
    ).rejects.toThrow(TableNotFreeError);
  });
});

describe('submitMatchScore', () => {
  it('moves a valid score to validation, keeps the table and alerts the referee', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);
    context.eventBus.clear();

    const view = await submit(context, firstMatch.id, WIN_FOR_PLAYER_1);

    expect(view).toMatchObject({
      status: 'A_VALIDER',
      tableNumber: 1,
      phaseLabel: 'Poule A',
      sets: WIN_FOR_PLAYER_1,
      isScoreEntryEnabled: true,
    });
    await expect(tableStatus(context, 1)).resolves.toBe('OCCUPEE');
    expect(
      context.eventBus.published.find((event) => event.type === 'score-submitted'),
    ).toMatchObject({
      audience: 'ADMIN',
      data: { matchId: firstMatch.id, tableNumber: 1 },
    });
  });

  it('refuses an invalid score and leaves the match in progress', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);

    await expect(
      submit(context, firstMatch.id, [{ player1Points: 11, player2Points: 10 }]),
    ).rejects.toThrow(InvalidMatchScoreError);
    await expect(
      context.repositories.matches.findById(context.tournamentId, firstMatch.id),
    ).resolves.toMatchObject({ status: 'EN_COURS', sets: null });
  });

  it('refuses a second submission and a match that is not on a table', async () => {
    const { context, firstMatch, matches } = await startedPool();
    await assign(context, firstMatch.id, 1);
    await submit(context, firstMatch.id, WIN_FOR_PLAYER_1);

    await expect(submit(context, firstMatch.id, WIN_FOR_PLAYER_1)).rejects.toThrow(
      InvalidMatchStateTransitionError,
    );
    await expect(submit(context, matches[1]!.id, WIN_FOR_PLAYER_1)).rejects.toThrow(
      InvalidMatchStateTransitionError,
    );
  });

  it('refuses score entry from the table when the tournament uses paper sheets only', async () => {
    const { context, firstMatch } = await startedPool('PAPER_SHEET');
    await assign(context, firstMatch.id, 1);

    await expect(submit(context, firstMatch.id, WIN_FOR_PLAYER_1)).rejects.toThrow(
      ScoreEntryDisabledError,
    );
  });
});

describe('rejectMatchScore and validateMatch', () => {
  async function submitted() {
    const started = await startedPool();
    await assign(started.context, started.firstMatch.id, 1);
    await submit(started.context, started.firstMatch.id, WIN_FOR_PLAYER_1);
    started.context.clock.advanceMinutes(5);
    started.context.eventBus.clear();
    return started;
  }

  it('rejects the submitted score: the match is in progress again without a score', async () => {
    const { context, firstMatch } = await submitted();

    const view = await rejectMatchScore(context.dependencies, context.tournamentId, firstMatch.id);

    expect(view).toMatchObject({
      status: 'EN_COURS',
      sets: null,
      submittedAt: null,
      tableNumber: 1,
    });
  });

  it('validates the submitted score, names the winner and frees the table', async () => {
    const { context, firstMatch } = await submitted();

    const view = await validateMatch(
      context.dependencies,
      context.tournamentId,
      firstMatch.id,
      undefined,
    );

    expect(view).toMatchObject({
      status: 'TERMINE',
      tableNumber: null,
      winnerId: firstMatch.player1Id,
      finishedAt: new Date('2026-11-28T10:05:00.000Z'),
    });
    await expect(tableStatus(context, 1)).resolves.toBe('LIBRE');
    expect(context.eventBus.typesOf('PUBLIC')).toEqual(['table-changed', 'match-changed']);
  });

  it('lets the referee correct the score while validating', async () => {
    const { context, firstMatch } = await submitted();

    const view = await validateMatch(
      context.dependencies,
      context.tournamentId,
      firstMatch.id,
      WIN_FOR_PLAYER_2,
    );

    expect(view).toMatchObject({ winnerId: firstMatch.player2Id, sets: WIN_FOR_PLAYER_2 });
  });

  it('accepts a score entered directly for a match in progress', async () => {
    const { context, matches } = await startedPool();
    await assign(context, matches[0]!.id, 2);

    const view = await validateMatch(
      context.dependencies,
      context.tournamentId,
      matches[0]!.id,
      WIN_FOR_PLAYER_1,
    );

    expect(view.status).toBe('TERMINE');
    await expect(tableStatus(context, 2)).resolves.toBe('LIBRE');
  });

  it('refuses an invalid replacement score and keeps the match awaiting validation', async () => {
    const { context, firstMatch } = await submitted();

    await expect(
      validateMatch(context.dependencies, context.tournamentId, firstMatch.id, [
        { player1Points: 11, player2Points: 10 },
      ]),
    ).rejects.toThrow(InvalidMatchScoreError);
    await expect(tableStatus(context, 1)).resolves.toBe('OCCUPEE');
  });
});

describe('correctMatchResult and declareMatchForfeit', () => {
  it('corrects the score of a finished match and recomputes the winner', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);
    await validateMatch(
      context.dependencies,
      context.tournamentId,
      firstMatch.id,
      WIN_FOR_PLAYER_1,
    );
    context.clock.advanceMinutes(30);

    const view = await correctMatchResult(
      context.dependencies,
      context.tournamentId,
      firstMatch.id,
      WIN_FOR_PLAYER_2,
    );

    expect(view).toMatchObject({
      winnerId: firstMatch.player2Id,
      sets: WIN_FOR_PLAYER_2,
      finishedAt: new Date('2026-11-28T10:00:00.000Z'),
    });
  });

  it('refuses to correct a match that is not finished', async () => {
    const { context, firstMatch } = await startedPool();

    await expect(
      correctMatchResult(
        context.dependencies,
        context.tournamentId,
        firstMatch.id,
        WIN_FOR_PLAYER_1,
      ),
    ).rejects.toThrow(InvalidMatchStateTransitionError);
  });

  it('declares the forfeit of a ready match that has no table', async () => {
    const { context, matches } = await startedPool();

    const view = await declareMatchForfeit(
      context.dependencies,
      context.tournamentId,
      matches[1]!.id,
      matches[1]!.player2Id!,
    );

    expect(view).toMatchObject({
      status: 'TERMINE',
      winnerId: matches[1]!.player1Id,
      tableNumber: null,
    });
  });

  it('declares a forfeit: the opponent wins and the table is freed', async () => {
    const { context, firstMatch } = await startedPool();
    await assign(context, firstMatch.id, 1);

    const view = await declareMatchForfeit(
      context.dependencies,
      context.tournamentId,
      firstMatch.id,
      firstMatch.player1Id!,
    );

    expect(view).toMatchObject({
      status: 'TERMINE',
      winnerId: firstMatch.player2Id,
      forfeitedPlayerId: firstMatch.player1Id,
      tableNumber: null,
    });
    await expect(tableStatus(context, 1)).resolves.toBe('LIBRE');
    await expect(
      correctMatchResult(
        context.dependencies,
        context.tournamentId,
        firstMatch.id,
        WIN_FOR_PLAYER_1,
      ),
    ).rejects.toThrow(InvalidMatchStateTransitionError);
  });
});
