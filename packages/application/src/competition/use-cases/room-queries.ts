import { buildCallQueue, computeLastFinishedAt, type BusyPlayer } from '@tablo/domain';
import { MatchNotFoundError, TableNotFoundError } from '../errors';
import {
  findMatchOnTable,
  loadMatchViewContext,
  poolNameOf,
  requireBracket,
  toPlayerView,
  toPublicMatchView,
  toRoomMatchView,
  type MatchViewContext,
  type PlayerView,
  type PublicMatchView,
  type RoomMatchView,
  type RoomTableView,
} from '../match-views';
import type { CompetitionRepositories, MatchRecord } from '../ports/competition-ports';

export interface QueueEntryView {
  readonly matchId: string;
  readonly bracketId: string;
  readonly bracketName: string;
  readonly poolName: string | null;
  readonly position: number;
  readonly player1: PlayerView;
  readonly player2: PlayerView;
  readonly busyPlayers: readonly BusyPlayer[];
  readonly player1LastFinishedAt: Date | null;
  readonly player2LastFinishedAt: Date | null;
}

export interface RoomView {
  readonly tables: readonly RoomTableView[];
  readonly queue: readonly QueueEntryView[];
  readonly pendingValidation: readonly RoomMatchView[];
  readonly recentResults: readonly RoomMatchView[];
  readonly playedMatchCount: number;
  readonly totalMatchCount: number;
}

export interface ActiveTableMatch {
  readonly tableNumber: number;
  readonly match: PublicMatchView | null;
}

const RECENT_RESULT_COUNT = 10;

/** Photographie de la salle : tables, file d'appel, scores à valider, derniers résultats et compteurs. */
export async function getRoomView(
  repositories: CompetitionRepositories,
  tournamentId: string,
): Promise<RoomView> {
  const context = await loadMatchViewContext(repositories, tournamentId);
  const matches = await repositories.matches.listInActiveBrackets(tournamentId);
  const tables = await repositories.tournaments.findTablesByTournamentId(tournamentId);
  return {
    tables: tables.map((table) => ({
      number: table.number,
      status: table.status,
      match: toOptionalRoomMatch(findMatchOnTable(matches, table.number), context),
    })),
    queue: toQueueEntryViews(matches, context),
    pendingValidation: matches
      .filter((match) => match.status === 'A_VALIDER')
      .sort((first, second) => timeOf(first.submittedAt) - timeOf(second.submittedAt))
      .map((match) => toRoomMatchView(match, context)),
    recentResults: matches
      .filter((match) => match.status === 'TERMINE')
      .sort((first, second) => timeOf(second.finishedAt) - timeOf(first.finishedAt))
      .slice(0, RECENT_RESULT_COUNT)
      .map((match) => toRoomMatchView(match, context)),
    playedMatchCount: matches.filter((match) => match.status === 'TERMINE').length,
    totalMatchCount: matches.length,
  };
}

/** Match en cours ou à valider sur une table, vu par les joueurs ; `null` quand la table est libre. */
export async function getActiveTableMatch(
  repositories: CompetitionRepositories,
  tournamentId: string,
  tableNumber: number,
): Promise<ActiveTableMatch> {
  const table = await repositories.tables.find(tournamentId, tableNumber);
  if (table === undefined) {
    throw new TableNotFoundError(tableNumber);
  }
  const matches = await repositories.matches.listInActiveBrackets(tournamentId);
  const match = findMatchOnTable(matches, tableNumber);
  if (match === undefined) {
    return { tableNumber, match: null };
  }
  const context = await loadMatchViewContext(repositories, tournamentId);
  return { tableNumber, match: toPublicMatchView(match, context) };
}

/** Un match vu par les joueurs, quel que soit son statut. */
export async function getPublicMatch(
  repositories: CompetitionRepositories,
  tournamentId: string,
  matchId: string,
): Promise<PublicMatchView> {
  const match = await repositories.matches.findById(tournamentId, matchId);
  if (match === undefined) {
    throw new MatchNotFoundError(matchId);
  }
  return toPublicMatchView(match, await loadMatchViewContext(repositories, tournamentId));
}

function toQueueEntryViews(
  matches: readonly MatchRecord[],
  context: MatchViewContext,
): QueueEntryView[] {
  const entries = buildCallQueue(matches, computeLastFinishedAt(matches));
  return entries.map((entry) => {
    const match = matches.find((candidate) => candidate.id === entry.matchId) as MatchRecord;
    return {
      matchId: entry.matchId,
      bracketId: entry.bracketId,
      bracketName: requireBracket(match, context).name,
      poolName: poolNameOf(match, context),
      position: entry.position,
      player1: toPlayerView(entry.player1Id, context),
      player2: toPlayerView(entry.player2Id, context),
      busyPlayers: entry.busyPlayers,
      player1LastFinishedAt: entry.player1LastFinishedAt,
      player2LastFinishedAt: entry.player2LastFinishedAt,
    };
  });
}

function toOptionalRoomMatch(
  match: MatchRecord | undefined,
  context: MatchViewContext,
): RoomMatchView | null {
  return match === undefined ? null : toRoomMatchView(match, context);
}

function timeOf(date: Date | null): number {
  return date === null ? 0 : date.getTime();
}
