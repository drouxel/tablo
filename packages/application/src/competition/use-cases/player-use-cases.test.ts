import { describe, expect, it } from 'vitest';
import { InvalidPlayerError, PlayerInStartedBracketError, PlayerNotFoundError } from '../errors';
import {
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
} from '../testing/competition-context';
import { createPlayer, deletePlayer, listPlayers, updatePlayer } from './player-use-cases';
import { generateBracketPools } from './pool-use-cases';

describe('createPlayer', () => {
  it('creates a present player with a normalized name and a default rating of 0', async () => {
    const context = await createCompetitionContext();

    const player = await createPlayer(context.dependencies, context.tournamentId, {
      firstName: '  Léa ',
      lastName: 'DUPONT   Martin',
    });

    expect(player).toMatchObject({
      firstName: 'Léa',
      lastName: 'DUPONT Martin',
      rating: 0,
      globalStatus: 'PRESENT',
      bracketIds: [],
    });
    await expect(listPlayers(context.repositories, context.tournamentId)).resolves.toHaveLength(1);
  });

  it('rejects an invalid player with every violated rule and stores nothing', async () => {
    const context = await createCompetitionContext();

    const rejection = createPlayer(context.dependencies, context.tournamentId, {
      firstName: ' ',
      lastName: '',
      rating: -5,
    });

    await expect(rejection).rejects.toThrow(InvalidPlayerError);
    await expect(rejection).rejects.toMatchObject({
      violations: ['FIRST_NAME_REQUIRED', 'LAST_NAME_REQUIRED', 'RATING_INVALID'],
    });
    await expect(listPlayers(context.repositories, context.tournamentId)).resolves.toEqual([]);
  });
});

describe('updatePlayer', () => {
  it('changes the identity and rating', async () => {
    const context = await createCompetitionContext();
    const player = await createPlayer(context.dependencies, context.tournamentId, {
      firstName: 'Lucas',
      lastName: 'Martin',
    });

    const updated = await updatePlayer(context.dependencies, context.tournamentId, player.id, {
      firstName: 'Lucas',
      lastName: 'Martin-Durand',
      rating: 1790,
    });

    expect(updated).toMatchObject({ lastName: 'Martin-Durand', rating: 1790 });
  });

  it('rejects an invalid update and an unknown player', async () => {
    const context = await createCompetitionContext();
    const player = await createPlayer(context.dependencies, context.tournamentId, {
      firstName: 'Lucas',
      lastName: 'Martin',
    });

    await expect(
      updatePlayer(context.dependencies, context.tournamentId, player.id, {
        firstName: '',
        lastName: 'Martin',
        rating: 0,
      }),
    ).rejects.toThrow(InvalidPlayerError);
    await expect(
      updatePlayer(context.dependencies, context.tournamentId, 'unknown', {
        firstName: 'A',
        lastName: 'B',
        rating: 0,
      }),
    ).rejects.toThrow(PlayerNotFoundError);
  });
});

describe('deletePlayer', () => {
  it('deletes the player, drops his registrations and discards the draft pools', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const [first] = await addRegisteredPlayers(context, bracket.id, 4);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);

    await deletePlayer(context.dependencies, context.tournamentId, first!.id);

    await expect(listPlayers(context.repositories, context.tournamentId)).resolves.toHaveLength(3);
    await expect(
      context.repositories.pools.listByBracket(context.tournamentId, bracket.id),
    ).resolves.toEqual([]);
    await expect(
      context.repositories.brackets.findById(context.tournamentId, bracket.id),
    ).resolves.toMatchObject({ registeredPlayerCount: 3 });
  });

  it('refuses to delete a player registered in a bracket that has started', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    const [first] = await addRegisteredPlayers(context, bracket.id, 3);
    context.competition.setBracketStatus(bracket.id, 'ACTIF');

    await expect(
      deletePlayer(context.dependencies, context.tournamentId, first!.id),
    ).rejects.toThrow(PlayerInStartedBracketError);
  });

  it('rejects an unknown player', async () => {
    const context = await createCompetitionContext();

    await expect(
      deletePlayer(context.dependencies, context.tournamentId, 'unknown'),
    ).rejects.toThrow(PlayerNotFoundError);
  });
});
