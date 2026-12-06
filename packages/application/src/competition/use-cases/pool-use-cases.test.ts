import { describe, expect, it } from 'vitest';
import {
  BracketNotEditableError,
  FinalPhaseNotReadyError,
  PoolMoveRejectedError,
  PoolsNotGeneratableError,
  PoolsNotGeneratedError,
} from '../errors';
import {
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
  type CompetitionContext,
} from '../testing/competition-context';
import { changePlayerStatus } from './change-player-status';
import {
  generateBracketPools,
  movePlayerBetweenBracketPools,
  startBracket,
} from './pool-use-cases';

const generate = (context: CompetitionContext, bracketId: string) =>
  generateBracketPools(context.dependencies, context.tournamentId, bracketId);

describe('generateBracketPools', () => {
  it('splits 10 registered players into pools of 4, 3 and 3 with their matches ready', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const players = await addRegisteredPlayers(context, bracket.id, 10);

    const detail = await generate(context, bracket.id);

    expect(detail.pools.map((pool) => [pool.name, pool.playerIds.length])).toEqual([
      ['A', 4],
      ['B', 3],
      ['C', 3],
    ]);
    expect(detail.pools.map((pool) => pool.playerIds[0])).toEqual([
      players[0]!.id,
      players[1]!.id,
      players[2]!.id,
    ]);
    expect(detail.matches).toHaveLength(12);
    expect(detail.matches.every((match) => match.status === 'PRET')).toBe(true);
    const firstPoolMatches = detail.matches.filter((match) => match.poolId === detail.pools[0]!.id);
    expect(firstPoolMatches.map((match) => match.position)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('uses only the players whose status is present', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const players = await addRegisteredPlayers(context, bracket.id, 7);
    await changePlayerStatus(context.dependencies, context.tournamentId, players[6]!.id, 'ABSENT');

    const detail = await generate(context, bracket.id);

    expect(detail.pools.flatMap((pool) => pool.playerIds)).toHaveLength(6);
    expect(detail.pools.flatMap((pool) => pool.playerIds)).not.toContain(players[6]!.id);
  });

  it('replaces the previous pools when generated again', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 6);
    const first = await generate(context, bracket.id);

    const second = await generate(context, bracket.id);

    expect(second.pools).toHaveLength(2);
    expect(second.pools.map((pool) => pool.id)).not.toEqual(first.pools.map((pool) => pool.id));
    expect(second.matches).toHaveLength(6);
  });

  it('puts everybody in one pool for a single-pool bracket', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context, {
      name: 'Poule',
      format: 'POULE_UNIQUE',
      poolPhase: null,
    });
    await addRegisteredPlayers(context, bracket.id, 6);

    const detail = await generate(context, bracket.id);

    expect(detail.pools).toHaveLength(1);
    expect(detail.pools[0]).toMatchObject({ name: 'A' });
    expect(detail.pools[0]!.playerIds).toHaveLength(6);
    expect(detail.matches).toHaveLength(15);
  });

  it.each([
    ['TABLEAU_DIRECT', 4, 'FORMAT_HAS_NO_POOLS'],
    ['POULES_PUIS_TABLEAU', 2, 'NOT_ENOUGH_PLAYERS'],
    ['POULES_PUIS_TABLEAU', 5, 'NO_VALID_POOL_DISTRIBUTION'],
    ['POULE_UNIQUE', 1, 'NOT_ENOUGH_PLAYERS'],
  ] as const)('refuses %s with %i players: %s', async (format, playerCount, reason) => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(
      context,
      format === 'POULES_PUIS_TABLEAU' ? {} : { format, poolPhase: null },
    );
    await addRegisteredPlayers(context, bracket.id, playerCount);

    const rejection = generate(context, bracket.id);

    await expect(rejection).rejects.toThrow(PoolsNotGeneratableError);
    await expect(rejection).rejects.toMatchObject({ reason });
  });

  it('refuses a bracket that has started', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    context.competition.setBracketStatus(bracket.id, 'ACTIF');

    await expect(generate(context, bracket.id)).rejects.toThrow(BracketNotEditableError);
  });
});

describe('movePlayerBetweenBracketPools', () => {
  async function generatedContext() {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const players = await addRegisteredPlayers(context, bracket.id, 10);
    const detail = await generate(context, bracket.id);
    return { context, bracket, players, detail };
  }

  it('moves the player and recomputes the matches of both pools only', async () => {
    const { context, bracket, players, detail } = await generatedContext();
    const [poolA, poolB, poolC] = detail.pools;
    const movedPlayerId = poolA!.playerIds[3]!;

    const moved = await movePlayerBetweenBracketPools(
      context.dependencies,
      context.tournamentId,
      bracket.id,
      movedPlayerId,
      poolB!.id,
    );

    const sizes = moved.pools.map((pool) => pool.playerIds.length);
    expect(sizes).toEqual([3, 4, 3]);
    expect(moved.pools[1]!.playerIds).toContain(movedPlayerId);
    expect(moved.matches.filter((match) => match.poolId === poolA!.id)).toHaveLength(3);
    expect(moved.matches.filter((match) => match.poolId === poolB!.id)).toHaveLength(6);
    const untouchedBefore = detail.matches.filter((match) => match.poolId === poolC!.id);
    const untouchedAfter = moved.matches.filter((match) => match.poolId === poolC!.id);
    expect(untouchedAfter.map((match) => match.id)).toEqual(
      untouchedBefore.map((match) => match.id),
    );
    expect(players).toHaveLength(10);
  });

  it.each([
    ['unknown-player', 1, 'PLAYER_NOT_FOUND'],
    ['member-of-first-pool', 0, 'PLAYER_ALREADY_IN_TARGET_POOL'],
  ])('rejects %s', async (_label, targetIndex, code) => {
    const { context, bracket, detail } = await generatedContext();
    const playerId = _label === 'unknown-player' ? 'unknown' : detail.pools[0]!.playerIds[0]!;

    const rejection = movePlayerBetweenBracketPools(
      context.dependencies,
      context.tournamentId,
      bracket.id,
      playerId,
      detail.pools[targetIndex]!.id,
    );

    await expect(rejection).rejects.toThrow(PoolMoveRejectedError);
    await expect(rejection).rejects.toMatchObject({ code });
  });

  it('rejects an unknown target pool', async () => {
    const { context, bracket, detail } = await generatedContext();

    await expect(
      movePlayerBetweenBracketPools(
        context.dependencies,
        context.tournamentId,
        bracket.id,
        detail.pools[0]!.playerIds[0]!,
        'unknown-pool',
      ),
    ).rejects.toMatchObject({ code: 'TARGET_POOL_NOT_FOUND' });
  });

  it('refuses to leave a pool with fewer than 2 players', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 6);
    const detail = await generate(context, bracket.id);
    const [poolA, poolB] = detail.pools;
    await movePlayerBetweenBracketPools(
      context.dependencies,
      context.tournamentId,
      bracket.id,
      poolA!.playerIds[0]!,
      poolB!.id,
    );
    const afterFirstMove = await movePlayerBetweenBracketPools(
      context.dependencies,
      context.tournamentId,
      bracket.id,
      poolA!.playerIds[1]!,
      poolB!.id,
    ).catch((error: unknown) => error);

    expect(afterFirstMove).toMatchObject({ code: 'SOURCE_POOL_TOO_SMALL' });
  });

  it('refuses to adjust a bracket that has started', async () => {
    const { context, bracket, detail } = await generatedContext();
    await startBracket(context.dependencies, context.tournamentId, bracket.id);

    await expect(
      movePlayerBetweenBracketPools(
        context.dependencies,
        context.tournamentId,
        bracket.id,
        detail.pools[0]!.playerIds[0]!,
        detail.pools[1]!.id,
      ),
    ).rejects.toThrow(BracketNotEditableError);
  });
});

describe('startBracket', () => {
  it('validates the pools and makes the bracket active', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 6);
    await generate(context, bracket.id);

    const detail = await startBracket(context.dependencies, context.tournamentId, bracket.id);

    expect(detail.bracket.status).toBe('ACTIF');
    expect(detail.matches.every((match) => match.status === 'PRET')).toBe(true);
    expect(context.eventBus.published).toEqual([
      {
        type: 'bracket-changed',
        data: { bracketId: bracket.id },
        audience: 'PUBLIC',
        tournamentId: context.tournamentId,
      },
    ]);
  });

  it('requires generated pools, a format with pools and a draft bracket', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const direct = await addBracket(context, {
      name: 'Direct',
      format: 'TABLEAU_DIRECT',
      poolPhase: null,
    });

    await expect(
      startBracket(context.dependencies, context.tournamentId, bracket.id),
    ).rejects.toThrow(PoolsNotGeneratedError);
    await expect(
      startBracket(context.dependencies, context.tournamentId, direct.id),
    ).rejects.toThrow(FinalPhaseNotReadyError);
    context.competition.setBracketStatus(bracket.id, 'ACTIF');
    await expect(
      startBracket(context.dependencies, context.tournamentId, bracket.id),
    ).rejects.toThrow(BracketNotEditableError);
  });
});
