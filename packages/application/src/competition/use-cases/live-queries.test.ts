import type { SetScore } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import { TournamentNotFoundError } from '../../tournaments/errors';
import {
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
  startBracketWithPlayers,
  type CompetitionContext,
} from '../testing/competition-context';
import { getLiveView } from './live-queries';
import { changePlayerStatus } from './change-player-status';
import { assignMatchToTable, validateMatch } from './match-commands';

const PLAYER_1_WINS: SetScore[] = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 9 },
];

const live = (context: CompetitionContext) =>
  getLiveView({ repositories: context.repositories, clock: context.clock }, context.tournamentId);

async function finishMatch(context: CompetitionContext, matchId: string, tableNumber = 1) {
  await assignMatchToTable(context.dependencies, context.tournamentId, matchId, tableNumber);
  await validateMatch(context.dependencies, context.tournamentId, matchId, PLAYER_1_WINS);
}

describe('getLiveView', () => {
  it('stamps the snapshot with the server clock and lists every table', async () => {
    const context = await createCompetitionContext();

    const view = await live(context);

    expect(view.generatedAt).toEqual(new Date('2026-11-28T10:00:00.000Z'));
    expect(view.tables).toEqual([
      { number: 1, status: 'LIBRE', match: null },
      { number: 2, status: 'LIBRE', match: null },
    ]);
    expect(view.pools).toEqual([]);
    expect(view.brackets).toEqual([]);
  });

  it('rejects an unknown tournament', async () => {
    const context = await createCompetitionContext();

    await expect(
      getLiveView({ repositories: context.repositories, clock: context.clock }, 'unknown'),
    ).rejects.toThrow(TournamentNotFoundError);
  });

  it('shows the match on its table and the brackets progress', async () => {
    const context = await createCompetitionContext();
    const { matches } = await startBracketWithPlayers(context, 3);
    await finishMatch(context, matches[0]!.id);
    await assignMatchToTable(context.dependencies, context.tournamentId, matches[1]!.id, 2);

    const view = await live(context);

    expect(view.tables[1]).toMatchObject({
      number: 2,
      status: 'OCCUPEE',
      match: { matchId: matches[1]!.id, status: 'EN_COURS', poolName: 'Poule A', tableNumber: 2 },
    });
    expect(view.tables[1]!.match!.startedAt).toEqual(new Date('2026-11-28T10:00:00.000Z'));
    expect(view.brackets).toMatchObject([
      { name: 'Seniors M', status: 'ACTIF', playedMatchCount: 1, totalMatchCount: 3 },
    ]);
  });

  it('ranks each pool provisionally with the played results', async () => {
    const context = await createCompetitionContext();
    const { matches } = await startBracketWithPlayers(context, 3);
    await finishMatch(context, matches[0]!.id);

    const [pool] = (await live(context)).pools;

    expect(pool).toMatchObject({ name: 'Poule A', bracketName: 'Seniors M', isComplete: false });
    expect(pool!.matches).toHaveLength(3);
    const winner = pool!.standings.find((standing) => standing.playerId === matches[0]!.player1Id);
    expect(winner?.displayName).toMatch(/^Prenom\d+ Nom\d+$/);
    expect(winner).toMatchObject({
      rank: 1,
      matchPoints: 2,
      wins: 1,
      setsWon: 3,
      setsLost: 0,
    });
  });

  it('counts a forfeit without sets and completes the pool when every match is finished', async () => {
    const context = await createCompetitionContext();
    const { matches, players } = await startBracketWithPlayers(context, 3);
    await finishMatch(context, matches[0]!.id);
    const forfeiterId = players.find(
      (player) => ![matches[0]!.player1Id, matches[0]!.player2Id].includes(player.id),
    )!.id;
    await changePlayerStatus(context.dependencies, context.tournamentId, forfeiterId, 'FORFAIT');

    const [pool] = (await live(context)).pools;

    expect(pool!.isComplete).toBe(true);
    const forfeiter = pool!.standings.find((standing) => standing.playerId === forfeiterId);
    expect(forfeiter).toMatchObject({ forfeits: 2, matchPoints: 0 });
  });

  it('keeps draft brackets out of the pools and shows no progress for them', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context);
    await addRegisteredPlayers(context, bracket.id, 3);

    const view = await live(context);

    expect(view.pools).toEqual([]);
    expect(view.brackets).toMatchObject([
      { name: 'Seniors M', status: 'BROUILLON', playedMatchCount: 0, totalMatchCount: 0 },
    ]);
  });
});
