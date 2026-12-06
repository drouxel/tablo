import type { ScoreEntryMode, SetScore } from '@tablo/domain';
import type { TableStatus } from '../tournaments/ports/tournament-ports';
import type {
  BracketRecord,
  CompetitionRepositories,
  MatchRecord,
  PlayerRecord,
  PoolRecord,
} from './ports/competition-ports';
import { TournamentNotFoundError } from '../tournaments/errors';
import type { MatchStatus } from '@tablo/domain';

export interface PlayerView {
  readonly id: string;
  readonly displayName: string;
}

export interface RoomMatchView {
  readonly matchId: string;
  readonly bracketId: string;
  readonly bracketName: string;
  readonly poolName: string | null;
  readonly position: number;
  readonly status: MatchStatus;
  readonly tableNumber: number | null;
  readonly setsToWin: number;
  readonly pointsPerSet: number;
  readonly player1: PlayerView;
  readonly player2: PlayerView;
  readonly sets: readonly SetScore[] | null;
  readonly startedAt: Date | null;
  readonly submittedAt: Date | null;
  readonly finishedAt: Date | null;
  readonly winnerId: string | null;
  readonly forfeitedPlayerId: string | null;
}

export interface PublicMatchView {
  readonly matchId: string;
  readonly bracketName: string;
  readonly phaseLabel: string | null;
  readonly tableNumber: number | null;
  readonly status: MatchStatus;
  readonly setsToWin: number;
  readonly pointsPerSet: number;
  readonly player1: PlayerView;
  readonly player2: PlayerView;
  readonly sets: readonly SetScore[] | null;
  readonly winnerId: string | null;
  readonly isScoreEntryEnabled: boolean;
}

export interface RoomTableView {
  readonly number: number;
  readonly status: TableStatus;
  readonly match: RoomMatchView | null;
}

/** Noms et règles nécessaires pour présenter des matchs à l'écran. */
export interface MatchViewContext {
  readonly brackets: ReadonlyMap<string, BracketRecord>;
  readonly poolsByBracket: ReadonlyMap<string, readonly PoolRecord[]>;
  readonly poolNames: ReadonlyMap<string, string>;
  readonly players: ReadonlyMap<string, PlayerRecord>;
  readonly scoreEntryMode: ScoreEntryMode;
}

export async function loadMatchViewContext(
  repositories: CompetitionRepositories,
  tournamentId: string,
): Promise<MatchViewContext> {
  const tournament = await repositories.tournaments.findById(tournamentId);
  if (tournament === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  const brackets = await repositories.brackets.listByTournament(tournamentId);
  const poolsByBracket = new Map<string, readonly PoolRecord[]>();
  const poolNames = new Map<string, string>();
  for (const bracket of brackets) {
    const pools = await repositories.pools.listByBracket(tournamentId, bracket.id);
    poolsByBracket.set(bracket.id, pools);
    pools.forEach((pool) => poolNames.set(pool.id, `Poule ${pool.name}`));
  }
  const players = await repositories.players.listByTournament(tournamentId);
  return {
    brackets: new Map(brackets.map((bracket) => [bracket.id, bracket])),
    poolsByBracket,
    poolNames,
    players: new Map(players.map((player) => [player.id, player])),
    scoreEntryMode: tournament.scoreEntryMode,
  };
}

export function toPlayerView(playerId: string | null, context: MatchViewContext): PlayerView {
  const player = playerId === null ? undefined : context.players.get(playerId);
  return {
    id: playerId ?? '',
    displayName: player === undefined ? '' : `${player.firstName} ${player.lastName}`,
  };
}

export function toRoomMatchView(match: MatchRecord, context: MatchViewContext): RoomMatchView {
  const bracket = requireBracket(match, context);
  return {
    matchId: match.id,
    bracketId: match.bracketId,
    bracketName: bracket.name,
    poolName: poolNameOf(match, context),
    position: match.position,
    status: match.status,
    tableNumber: match.tableNumber,
    setsToWin: bracket.setsToWin,
    pointsPerSet: bracket.pointsPerSet,
    player1: toPlayerView(match.player1Id, context),
    player2: toPlayerView(match.player2Id, context),
    sets: match.sets,
    startedAt: match.startedAt,
    submittedAt: match.submittedAt,
    finishedAt: match.finishedAt,
    winnerId: match.winnerId,
    forfeitedPlayerId: match.forfeitedPlayerId,
  };
}

export function toPublicMatchView(match: MatchRecord, context: MatchViewContext): PublicMatchView {
  const bracket = requireBracket(match, context);
  return {
    matchId: match.id,
    bracketName: bracket.name,
    phaseLabel: poolNameOf(match, context),
    tableNumber: match.tableNumber,
    status: match.status,
    setsToWin: bracket.setsToWin,
    pointsPerSet: bracket.pointsPerSet,
    player1: toPlayerView(match.player1Id, context),
    player2: toPlayerView(match.player2Id, context),
    sets: match.sets,
    winnerId: match.winnerId,
    isScoreEntryEnabled: context.scoreEntryMode !== 'PAPER_SHEET',
  };
}

export function poolNameOf(match: MatchRecord, context: MatchViewContext): string | null {
  return match.poolId === null ? match.roundName : (context.poolNames.get(match.poolId) ?? null);
}

export function requireBracket(match: MatchRecord, context: MatchViewContext): BracketRecord {
  const bracket = context.brackets.get(match.bracketId);
  if (bracket === undefined) {
    throw new Error(`Bracket ${match.bracketId} of match ${match.id} is missing`);
  }
  return bracket;
}

/** Match en cours ou en attente de validation sur une table, s'il y en a un. */
export function findMatchOnTable(
  matches: readonly MatchRecord[],
  tableNumber: number,
): MatchRecord | undefined {
  return matches.find(
    (match) =>
      match.tableNumber === tableNumber &&
      (match.status === 'EN_COURS' || match.status === 'A_VALIDER'),
  );
}
