import { describe, expect, it } from 'vitest';
import {
  AlreadyRegisteredError,
  BracketNotEditableError,
  BracketNotFoundError,
  NotRegisteredError,
  RegistrationPolicyConflictError,
} from '../errors';
import { TournamentNotFoundError } from '../../tournaments/errors';
import {
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
  type CompetitionContext,
} from '../testing/competition-context';
import { createPlayer } from './player-use-cases';
import { generateBracketPools } from './pool-use-cases';
import { registerPlayer, unregisterPlayer } from './registration-use-cases';

async function createLucas(context: CompetitionContext) {
  return createPlayer(context.dependencies, context.tournamentId, {
    firstName: 'Lucas',
    lastName: 'Martin',
  });
}

describe('registerPlayer', () => {
  it('registers a player in a draft bracket', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const player = await createLucas(context);

    const registered = await registerPlayer(
      context.dependencies,
      context.tournamentId,
      player.id,
      bracket.id,
      false,
    );

    expect(registered.bracketIds).toEqual([bracket.id]);
  });

  it('rejects a second registration and an unknown bracket', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const player = await createLucas(context);
    await registerPlayer(context.dependencies, context.tournamentId, player.id, bracket.id, false);

    await expect(
      registerPlayer(context.dependencies, context.tournamentId, player.id, bracket.id, false),
    ).rejects.toThrow(AlreadyRegisteredError);
    await expect(
      registerPlayer(context.dependencies, context.tournamentId, player.id, 'unknown', false),
    ).rejects.toThrow(BracketNotFoundError);
  });

  it('rejects a bracket that has started', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const player = await createLucas(context);
    context.competition.setBracketStatus(bracket.id, 'ACTIF');

    await expect(
      registerPlayer(context.dependencies, context.tournamentId, player.id, bracket.id, false),
    ).rejects.toThrow(BracketNotEditableError);
  });

  it('warns when the maximum of brackets is reached and registers anyway when forced', async () => {
    const context = await createCompetitionContext({ kind: 'MAX_N', maximumBracketsPerPlayer: 2 });
    const first = await addBracket(context, { name: 'Tableau A' });
    const second = await addBracket(context, { name: 'Tableau B' });
    const third = await addBracket(context, { name: 'Tableau Loisirs' });
    const player = await createLucas(context);
    for (const bracket of [first, second]) {
      await registerPlayer(
        context.dependencies,
        context.tournamentId,
        player.id,
        bracket.id,
        false,
      );
    }

    const rejection = registerPlayer(
      context.dependencies,
      context.tournamentId,
      player.id,
      third.id,
      false,
    );
    const forced = await registerPlayer(
      context.dependencies,
      context.tournamentId,
      player.id,
      third.id,
      true,
    );

    await expect(rejection).rejects.toThrow(RegistrationPolicyConflictError);
    await expect(rejection).rejects.toMatchObject({
      conflict: { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: 2 },
    });
    expect(forced.bracketIds).toHaveLength(3);
  });

  it('applies exclusive groups between brackets', async () => {
    const context = await createCompetitionContext({ kind: 'EXCLUSIVE_GROUPS' });
    const morning = await addBracket(context, { name: 'Matin A', exclusiveGroup: 'matin' });
    const otherMorning = await addBracket(context, { name: 'Matin B', exclusiveGroup: 'matin' });
    const player = await createLucas(context);
    await registerPlayer(context.dependencies, context.tournamentId, player.id, morning.id, false);

    await expect(
      registerPlayer(context.dependencies, context.tournamentId, player.id, otherMorning.id, false),
    ).rejects.toMatchObject({
      conflict: { kind: 'EXCLUSIVE_GROUP_CONFLICT', conflictingBracketIds: [morning.id] },
    });
  });

  it('discards the generated pools of the bracket', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 4);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);
    const newcomer = await createLucas(context);

    await registerPlayer(
      context.dependencies,
      context.tournamentId,
      newcomer.id,
      bracket.id,
      false,
    );

    await expect(
      context.repositories.pools.listByBracket(context.tournamentId, bracket.id),
    ).resolves.toEqual([]);
  });
});

describe('registerPlayer on an unknown tournament', () => {
  it('fails when the policy has to be checked but the tournament does not exist', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const player = await createLucas(context);

    await expect(
      registerPlayer(context.dependencies, 'other-tournament', player.id, bracket.id, false),
    ).rejects.toThrow(TournamentNotFoundError);
  });
});

describe('unregisterPlayer', () => {
  it('removes the registration and discards the generated pools', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const [first] = await addRegisteredPlayers(context, bracket.id, 4);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);

    const unregistered = await unregisterPlayer(
      context.dependencies,
      context.tournamentId,
      first!.id,
      bracket.id,
    );

    expect(unregistered.bracketIds).toEqual([]);
    await expect(
      context.repositories.pools.listByBracket(context.tournamentId, bracket.id),
    ).resolves.toEqual([]);
  });

  it('rejects a player who is not registered and a bracket that has started', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const player = await createLucas(context);

    await expect(
      unregisterPlayer(context.dependencies, context.tournamentId, player.id, bracket.id),
    ).rejects.toThrow(NotRegisteredError);
    context.competition.setBracketStatus(bracket.id, 'ACTIF');
    await expect(
      unregisterPlayer(context.dependencies, context.tournamentId, player.id, bracket.id),
    ).rejects.toThrow(BracketNotEditableError);
  });
});
