import type { SetScore } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import { MatchNotFoundError, TableNotFoundError } from '../errors';
import {
  createCompetitionContext,
  startBracketWithPlayers,
  type CompetitionContext,
} from '../testing/competition-context';
import { assignMatchToTable, submitMatchScore, validateMatch } from './match-commands';
import { getActiveTableMatch, getPublicMatch, getRoomView } from './room-queries';

const WIN: SetScore[] = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 9 },
];

async function startedRoom() {
  const context = await createCompetitionContext();
  const started = await startBracketWithPlayers(context, 4);
  return { context, ...started };
}

const room = (context: CompetitionContext) =>
  getRoomView(context.repositories, context.tournamentId);

describe('getRoomView', () => {
  it('lists every table and the ready matches in the call queue', async () => {
    const { context, matches } = await startedRoom();

    const view = await room(context);

    expect(view.tables).toHaveLength(2);
    expect(view.tables.every((table) => table.status === 'LIBRE' && table.match === null)).toBe(
      true,
    );
    expect(view.queue).toHaveLength(matches.length);
    expect(view.queue[0]).toMatchObject({
      bracketName: 'Seniors M',
      poolName: 'Poule A',
      busyPlayers: [],
      player1LastFinishedAt: null,
    });
    expect(view).toMatchObject({ playedMatchCount: 0, totalMatchCount: matches.length });
  });

  it('shows the match on its table and locks the queue entries of busy players', async () => {
    const { context, matches } = await startedRoom();
    await assignMatchToTable(context.dependencies, context.tournamentId, matches[0]!.id, 2);

    const view = await room(context);

    expect(view.tables[1]).toMatchObject({
      number: 2,
      status: 'OCCUPEE',
      match: { status: 'EN_COURS' },
    });
    const lockedEntries = view.queue.filter((entry) => entry.busyPlayers.length > 0);
    expect(lockedEntries.length).toBeGreaterThan(0);
    expect(lockedEntries.every((entry) => entry.busyPlayers[0]?.tableNumber === 2)).toBe(true);
    expect(view.queue.some((entry) => entry.matchId === matches[0]!.id)).toBe(false);
  });

  it('lists pending validations oldest first and the rest times of finished players', async () => {
    const { context, matches } = await startedRoom();
    const [first, second] = [
      matches[0]!,
      matches.find(
        (match) =>
          ![match.player1Id, match.player2Id].some((id) =>
            [matches[0]!.player1Id, matches[0]!.player2Id].includes(id),
          ),
      )!,
    ];
    await assignMatchToTable(context.dependencies, context.tournamentId, second.id, 1);
    await submitMatchScore(context.dependencies, context.tournamentId, second.id, WIN);
    context.clock.advanceMinutes(3);
    await assignMatchToTable(context.dependencies, context.tournamentId, first.id, 2);
    await submitMatchScore(context.dependencies, context.tournamentId, first.id, WIN);
    context.clock.advanceMinutes(2);
    await validateMatch(context.dependencies, context.tournamentId, second.id, undefined);

    const view = await room(context);

    expect(view.pendingValidation.map((match) => match.matchId)).toEqual([first.id]);
    expect(view.recentResults.map((match) => match.matchId)).toEqual([second.id]);
    expect(view.playedMatchCount).toBe(1);
    const entryOfFinishedPlayer = view.queue.find((entry) =>
      [entry.player1.id, entry.player2.id].includes(second.player1Id!),
    );
    expect(
      entryOfFinishedPlayer?.player1LastFinishedAt ?? entryOfFinishedPlayer?.player2LastFinishedAt,
    ).toEqual(new Date('2026-11-28T10:05:00.000Z'));
  });

  it('orders several pending validations by submission time and ignores unsubmitted ones', async () => {
    const context = await createCompetitionContext();
    const { matches } = await startBracketWithPlayers(context, 6);
    const [first, second] = [matches[0]!, matches[3]!];
    await assignMatchToTable(context.dependencies, context.tournamentId, second.id, 1);
    await assignMatchToTable(context.dependencies, context.tournamentId, first.id, 2);
    await submitMatchScore(context.dependencies, context.tournamentId, first.id, WIN);
    context.clock.advanceMinutes(2);
    await submitMatchScore(context.dependencies, context.tournamentId, second.id, WIN);

    const view = await room(context);

    expect(view.pendingValidation.map((match) => match.matchId)).toEqual([first.id, second.id]);
  });

  it('keeps only the ten latest results, most recent first', async () => {
    const context = await createCompetitionContext();
    const { matches } = await startBracketWithPlayers(context, 12);
    for (const match of matches.slice(0, 11)) {
      await assignMatchToTable(context.dependencies, context.tournamentId, match.id, 1);
      await validateMatch(context.dependencies, context.tournamentId, match.id, WIN);
      context.clock.advanceMinutes(1);
    }

    const view = await room(context);

    expect(view.recentResults).toHaveLength(10);
    expect(view.recentResults[0]?.matchId).toBe(matches[10]!.id);
    expect(view.playedMatchCount).toBe(11);
  });
});

describe('public views', () => {
  it('shows the active match of a table and an empty table', async () => {
    const { context, matches } = await startedRoom();
    await assignMatchToTable(context.dependencies, context.tournamentId, matches[0]!.id, 2);

    const busy = await getActiveTableMatch(context.repositories, context.tournamentId, 2);
    const free = await getActiveTableMatch(context.repositories, context.tournamentId, 1);

    expect(busy.match).toMatchObject({
      matchId: matches[0]!.id,
      tableNumber: 2,
      status: 'EN_COURS',
    });
    expect(free).toEqual({ tableNumber: 1, match: null });
  });

  it('rejects a table that does not exist', async () => {
    const { context } = await startedRoom();

    await expect(
      getActiveTableMatch(context.repositories, context.tournamentId, 9),
    ).rejects.toThrow(TableNotFoundError);
  });

  it('shows any match by identifier and rejects an unknown one', async () => {
    const { context, matches } = await startedRoom();

    const view = await getPublicMatch(context.repositories, context.tournamentId, matches[3]!.id);

    expect(view).toMatchObject({ status: 'PRET', tableNumber: null, phaseLabel: 'Poule A' });
    await expect(
      getPublicMatch(context.repositories, context.tournamentId, 'unknown'),
    ).rejects.toThrow(MatchNotFoundError);
  });
});
