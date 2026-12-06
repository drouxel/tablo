import { describe, expect, it } from 'vitest';
import {
  BracketNameAlreadyUsedError,
  BracketNotEditableError,
  BracketNotFoundError,
  InvalidBracketConfigurationError,
} from '../errors';
import {
  POOLS_THEN_BRACKET,
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
} from '../testing/competition-context';
import {
  createBracket,
  deleteBracket,
  getBracketDetail,
  listBrackets,
  updateBracket,
} from './bracket-use-cases';
import { listPlayers } from './player-use-cases';
import { generateBracketPools } from './pool-use-cases';

describe('createBracket', () => {
  it('creates a draft bracket with a trimmed name and its configuration', async () => {
    const context = await createCompetitionContext();

    const bracket = await createBracket(context.dependencies, context.tournamentId, {
      ...POOLS_THEN_BRACKET,
      name: '  Toutes   Catégories ',
      exclusiveGroup: ' matin ',
    });

    expect(bracket).toMatchObject({
      name: 'Toutes Catégories',
      status: 'BROUILLON',
      setsToWin: 3,
      pointsPerSet: 11,
      exclusiveGroup: 'matin',
      registeredPlayerCount: 0,
    });
  });

  it('rejects an invalid configuration with its violations', async () => {
    const context = await createCompetitionContext();

    const rejection = createBracket(context.dependencies, context.tournamentId, {
      ...POOLS_THEN_BRACKET,
      name: '',
      setsToWin: 7,
    });

    await expect(rejection).rejects.toThrow(InvalidBracketConfigurationError);
    await expect(rejection).rejects.toMatchObject({
      violations: ['NAME_REQUIRED', 'SETS_TO_WIN_INVALID'],
    });
  });

  it('rejects a name already used, ignoring case and accents', async () => {
    const context = await createCompetitionContext();
    await addBracket(context, { name: 'Séniors' });

    await expect(addBracket(context, { name: 'seniors' })).rejects.toThrow(
      BracketNameAlreadyUsedError,
    );
  });
});

describe('updateBracket', () => {
  it('updates the configuration, keeps its own name and discards the generated pools', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 4);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);

    const updated = await updateBracket(context.dependencies, context.tournamentId, bracket.id, {
      ...POOLS_THEN_BRACKET,
      setsToWin: 2,
    });

    expect(updated).toMatchObject({ name: 'Seniors M', setsToWin: 2, registeredPlayerCount: 4 });
    await expect(
      context.repositories.pools.listByBracket(context.tournamentId, bracket.id),
    ).resolves.toEqual([]);
  });

  it('rejects the name of another bracket, a started bracket and an unknown bracket', async () => {
    const context = await createCompetitionContext();
    const first = await addBracket(context, { name: 'A' });
    const second = await addBracket(context, { name: 'B' });
    context.competition.setBracketStatus(second.id, 'ACTIF');

    await expect(
      updateBracket(context.dependencies, context.tournamentId, first.id, {
        ...POOLS_THEN_BRACKET,
        name: 'b',
      }),
    ).rejects.toThrow(BracketNameAlreadyUsedError);
    await expect(
      updateBracket(context.dependencies, context.tournamentId, second.id, POOLS_THEN_BRACKET),
    ).rejects.toThrow(BracketNotEditableError);
    await expect(
      updateBracket(context.dependencies, context.tournamentId, 'unknown', POOLS_THEN_BRACKET),
    ).rejects.toThrow(BracketNotFoundError);
  });
});

describe('deleteBracket', () => {
  it('deletes a draft bracket and unregisters its players', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 3);

    await deleteBracket(context.dependencies, context.tournamentId, bracket.id);

    await expect(listBrackets(context.repositories, context.tournamentId)).resolves.toEqual([]);
    const players = await listPlayers(context.repositories, context.tournamentId);
    expect(players.every((player) => player.bracketIds.length === 0)).toBe(true);
  });

  it('refuses to delete a started bracket', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    context.competition.setBracketStatus(bracket.id, 'ACTIF');

    await expect(
      deleteBracket(context.dependencies, context.tournamentId, bracket.id),
    ).rejects.toThrow(BracketNotEditableError);
  });
});

describe('getBracketDetail', () => {
  it('returns the bracket with its pools and matches', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 3);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);

    const detail = await getBracketDetail(context.repositories, context.tournamentId, bracket.id);

    expect(detail.bracket.registeredPlayerCount).toBe(3);
    expect(detail.pools).toHaveLength(1);
    expect(detail.matches).toHaveLength(3);
  });

  it('rejects an unknown bracket', async () => {
    const context = await createCompetitionContext();

    await expect(
      getBracketDetail(context.repositories, context.tournamentId, 'unknown'),
    ).rejects.toThrow(BracketNotFoundError);
  });
});
