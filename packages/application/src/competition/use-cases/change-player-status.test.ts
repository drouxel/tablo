import { describe, expect, it } from 'vitest';
import { PlayerNotFoundError } from '../errors';
import {
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
  startBracketWithPlayers,
} from '../testing/competition-context';
import { changePlayerStatus } from './change-player-status';
import { assignMatchToTable } from './match-commands';
import { generateBracketPools } from './pool-use-cases';

describe('changePlayerStatus', () => {
  it('changes the global status without any cascade for absent', async () => {
    const context = await createCompetitionContext();
    const [player] = await addRegisteredPlayers(context, (await addBracket(context)).id, 1);

    const change = await changePlayerStatus(
      context.dependencies,
      context.tournamentId,
      player!.id,
      'ABSENT',
    );

    expect(change.player.globalStatus).toBe('ABSENT');
    expect(change.forfeitCascade).toEqual({ awardedMatchCount: 0 });
    expect(context.eventBus.published).toEqual([]);
  });

  it('awards the unfinished matches of a forfeiting player to his opponents in a started bracket', async () => {
    const context = await createCompetitionContext();
    const { bracket, players } = await startBracketWithPlayers(context, 3);
    const forfeiting = players[0]!;

    const change = await changePlayerStatus(
      context.dependencies,
      context.tournamentId,
      forfeiting.id,
      'FORFAIT',
    );

    const matches = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );
    const forfeitedMatches = matches.filter((match) => match.forfeitedPlayerId === forfeiting.id);
    expect(change.player.globalStatus).toBe('FORFAIT');
    expect(change.forfeitCascade.awardedMatchCount).toBe(2);
    expect(forfeitedMatches.every((match) => match.status === 'TERMINE')).toBe(true);
    expect(forfeitedMatches.every((match) => match.winnerId !== forfeiting.id)).toBe(true);
    expect(forfeitedMatches.every((match) => match.finishedAt !== null)).toBe(true);
    expect(matches.filter((match) => match.status === 'PRET')).toHaveLength(1);
    expect(context.eventBus.typesOf('ADMIN')).toContain('room-changed');
  });

  it('also awards a match in progress and frees its table', async () => {
    const context = await createCompetitionContext();
    const { bracket, players, matches } = await startBracketWithPlayers(context, 3);
    const forfeiting = players[0]!;
    const liveMatch = matches.find(
      (match) => match.player1Id === forfeiting.id || match.player2Id === forfeiting.id,
    )!;
    await assignMatchToTable(context.dependencies, context.tournamentId, liveMatch.id, 1);
    context.eventBus.clear();

    const change = await changePlayerStatus(
      context.dependencies,
      context.tournamentId,
      forfeiting.id,
      'FORFAIT',
    );

    const matchesAfter = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );
    expect(change.forfeitCascade.awardedMatchCount).toBe(2);
    expect(matchesAfter.find((match) => match.id === liveMatch.id)).toMatchObject({
      status: 'TERMINE',
      tableNumber: null,
      forfeitedPlayerId: forfeiting.id,
    });
    await expect(context.repositories.tables.find(context.tournamentId, 1)).resolves.toMatchObject({
      status: 'LIBRE',
    });
    expect(
      context.eventBus.published.filter((event) => event.type === 'table-changed'),
    ).toHaveLength(1);
  });

  it('leaves the matches of a draft bracket untouched', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const players = await addRegisteredPlayers(context, bracket.id, 3);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);

    const change = await changePlayerStatus(
      context.dependencies,
      context.tournamentId,
      players[0]!.id,
      'FORFAIT',
    );

    expect(change.forfeitCascade.awardedMatchCount).toBe(0);
    const matches = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );
    expect(matches.every((match) => match.status === 'PRET')).toBe(true);
  });

  it('rejects an unknown player', async () => {
    const context = await createCompetitionContext();

    await expect(
      changePlayerStatus(context.dependencies, context.tournamentId, 'unknown', 'FORFAIT'),
    ).rejects.toThrow(PlayerNotFoundError);
  });
});
