import { describe, expect, it } from 'vitest';
import { TournamentNotFoundError } from '../tournaments/errors';
import { loadMatchViewContext, requireBracket, toPlayerView, toRoomMatchView } from './match-views';
import { createCompetitionContext, startBracketWithPlayers } from './testing/competition-context';

describe('match views', () => {
  it('fails to load the context of an unknown tournament', async () => {
    const context = await createCompetitionContext();

    await expect(loadMatchViewContext(context.repositories, 'other-tournament')).rejects.toThrow(
      TournamentNotFoundError,
    );
  });

  it('names players "Prénom Nom" and leaves unknown players empty', async () => {
    const context = await createCompetitionContext();
    const { players } = await startBracketWithPlayers(context, 3);
    const viewContext = await loadMatchViewContext(context.repositories, context.tournamentId);

    expect(toPlayerView(players[0]!.id, viewContext)).toEqual({
      id: players[0]!.id,
      displayName: 'Prenom1 Nom1',
    });
    expect(toPlayerView(null, viewContext)).toEqual({ id: '', displayName: '' });
    expect(toPlayerView('unknown', viewContext)).toEqual({ id: 'unknown', displayName: '' });
  });

  it('refuses a match whose bracket is missing', async () => {
    const context = await createCompetitionContext();
    const { matches } = await startBracketWithPlayers(context, 3);
    const viewContext = await loadMatchViewContext(context.repositories, context.tournamentId);
    const orphan = { ...matches[0]!, bracketId: 'missing-bracket' };

    expect(() => requireBracket(orphan, viewContext)).toThrow(/missing-bracket/);
    expect(() => toRoomMatchView(orphan, viewContext)).toThrow(/missing-bracket/);
  });

  it('gives no pool name to a match outside any pool', async () => {
    const context = await createCompetitionContext();
    const { matches } = await startBracketWithPlayers(context, 3);
    const viewContext = await loadMatchViewContext(context.repositories, context.tournamentId);

    expect(toRoomMatchView({ ...matches[0]!, poolId: null }, viewContext).poolName).toBeNull();
  });
});
