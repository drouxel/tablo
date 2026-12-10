import type { PlayerImportRow } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import { TournamentNotFoundError } from '../../tournaments/errors';
import { PlayerImportRejectedError } from '../errors';
import { addBracket, createCompetitionContext } from '../testing/competition-context';
import { importPlayers } from './import-players';
import { listPlayers } from './player-use-cases';

function row(
  lineNumber: number,
  lastName: string,
  firstName: string,
  rating: number,
  ...bracketNames: string[]
): PlayerImportRow {
  return { lineNumber, lastName, firstName, rating, bracketNames };
}

describe('importPlayers', () => {
  it('fails on an unknown tournament', async () => {
    const context = await createCompetitionContext();

    await expect(
      importPlayers(
        context.dependencies,
        'other-tournament',
        [row(1, 'Martin', 'Lucas', 1)],
        false,
      ),
    ).rejects.toThrow(TournamentNotFoundError);
  });

  it('creates every player present with their registrations', async () => {
    const context = await createCompetitionContext();
    const seniors = await addBracket(context, { name: 'Seniors M' });
    const dames = await addBracket(context, { name: 'Dames' });
    const rows = [
      row(2, 'Martin', 'Lucas', 1790, 'Seniors M', 'Dames'),
      row(3, 'Dupont', 'Léa', 650, 'Dames'),
    ];

    const result = await importPlayers(context.dependencies, context.tournamentId, rows, false);

    expect(result).toEqual({ createdPlayerCount: 2, registrationCount: 3 });
    const players = await listPlayers(context.repositories, context.tournamentId);
    expect(
      players.map((player) => [player.lastName, player.globalStatus, player.bracketIds]),
    ).toEqual([
      ['Martin', 'PRESENT', [seniors.id, dames.id]],
      ['Dupont', 'PRESENT', [dames.id]],
    ]);
  });

  it('rejects the whole file when a line is invalid and creates nobody', async () => {
    const context = await createCompetitionContext();
    await addBracket(context, { name: 'Seniors M' });

    const rejection = importPlayers(
      context.dependencies,
      context.tournamentId,
      [row(1, 'Martin', 'Lucas', 1, 'Seniors M'), row(2, 'Dupont', 'Léa', 1, 'Inconnu')],
      false,
    );

    await expect(rejection).rejects.toThrow(PlayerImportRejectedError);
    await expect(rejection).rejects.toMatchObject({
      lineErrors: [{ lineNumber: 2, code: 'UNKNOWN_BRACKET', detail: 'Inconnu' }],
      hasOnlyForceableErrors: false,
    });
    await expect(listPlayers(context.repositories, context.tournamentId)).resolves.toEqual([]);
  });

  it('rejects a player who already exists in the tournament', async () => {
    const context = await createCompetitionContext();
    await importPlayers(
      context.dependencies,
      context.tournamentId,
      [row(1, 'Martin', 'Lucas', 1)],
      false,
    );

    await expect(
      importPlayers(
        context.dependencies,
        context.tournamentId,
        [row(1, 'martin', 'LUCAS', 5)],
        false,
      ),
    ).rejects.toMatchObject({ lineErrors: [{ code: 'PLAYER_ALREADY_EXISTS' }] });
  });

  it('flags policy conflicts as forceable and imports them when forced', async () => {
    const context = await createCompetitionContext({ kind: 'MAX_N', maximumBracketsPerPlayer: 1 });
    await addBracket(context, { name: 'Tableau A' });
    await addBracket(context, { name: 'Tableau B' });
    const rows = [row(1, 'Martin', 'Lucas', 1, 'Tableau A', 'Tableau B')];

    const rejection = importPlayers(context.dependencies, context.tournamentId, rows, false);
    const forced = await importPlayers(context.dependencies, context.tournamentId, rows, true);

    await expect(rejection).rejects.toMatchObject({ hasOnlyForceableErrors: true });
    expect(forced).toEqual({ createdPlayerCount: 1, registrationCount: 2 });
  });
});
