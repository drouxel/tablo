import type { MatchStatus, SetScore } from '@tablo/domain';
import type { ClockPort } from '../../ports/clock.port';
import type { TableStatus } from '../../tournaments/ports/tournament-ports';
import {
  findMatchOnTable,
  loadMatchViewContext,
  poolNameOf,
  requireBracket,
  toPlayerView,
  type MatchViewContext,
  type PlayerView,
} from '../match-views';
import { rankPoolOfBracket, toLiveStandingView, type LiveStandingView } from '../pool-rankings';
import { toBracketTreeView, type BracketTreeView } from './final-phase-views';
import { loadTreeStates } from './knockout-trees';
import type {
  BracketRecord,
  CompetitionRepositories,
  MatchRecord,
} from '../ports/competition-ports';

export interface LiveMatchView {
  readonly matchId: string;
  readonly bracketName: string;
  readonly poolName: string | null;
  readonly status: MatchStatus;
  readonly tableNumber: number | null;
  readonly player1: PlayerView;
  readonly player2: PlayerView;
  readonly sets: readonly SetScore[] | null;
  readonly winnerId: string | null;
  readonly forfeitedPlayerId: string | null;
  readonly startedAt: Date | null;
}

export interface LiveTableView {
  readonly number: number;
  readonly status: TableStatus;
  readonly match: LiveMatchView | null;
}

export interface LivePoolView {
  readonly poolId: string;
  readonly name: string;
  readonly bracketId: string;
  readonly bracketName: string;
  readonly isComplete: boolean;
  readonly standings: readonly LiveStandingView[];
  readonly matches: readonly LiveMatchView[];
}

export interface LiveBracketView {
  readonly id: string;
  readonly name: string;
  readonly format: BracketRecord['format'];
  readonly status: BracketRecord['status'];
  readonly playedMatchCount: number;
  readonly totalMatchCount: number;
  readonly trees: readonly BracketTreeView[];
}

export interface LiveView {
  readonly generatedAt: Date;
  readonly tables: readonly LiveTableView[];
  readonly pools: readonly LivePoolView[];
  readonly brackets: readonly LiveBracketView[];
}

export interface LiveQueryDependencies {
  readonly repositories: CompetitionRepositories;
  readonly clock: ClockPort;
}

/** Photographie publique de la salle : tables, classements provisoires des poules, avancement des tableaux. */
export async function getLiveView(
  dependencies: LiveQueryDependencies,
  tournamentId: string,
): Promise<LiveView> {
  const { repositories, clock } = dependencies;
  const context = await loadMatchViewContext(repositories, tournamentId);
  const matches = await repositories.matches.listInActiveBrackets(tournamentId);
  const tables = await repositories.tournaments.findTablesByTournamentId(tournamentId);
  const brackets = [...context.brackets.values()];
  return {
    generatedAt: clock.now(),
    tables: tables.map((table) => {
      const match = findMatchOnTable(matches, table.number);
      return {
        number: table.number,
        status: table.status,
        match: match === undefined ? null : toLiveMatchView(match, context),
      };
    }),
    pools: brackets
      .filter((bracket) => bracket.status === 'ACTIF')
      .flatMap((bracket) => toLivePoolViews(bracket, matches, context)),
    brackets: await Promise.all(
      brackets.map((bracket) =>
        toLiveBracketView(repositories, tournamentId, bracket, matches, context),
      ),
    ),
  };
}

function toLivePoolViews(
  bracket: BracketRecord,
  matches: readonly MatchRecord[],
  context: MatchViewContext,
): LivePoolView[] {
  return (context.poolsByBracket.get(bracket.id) ?? []).map((pool) => {
    const ranking = rankPoolOfBracket(pool, matches);
    return {
      poolId: pool.id,
      name: `Poule ${pool.name}`,
      bracketId: bracket.id,
      bracketName: bracket.name,
      isComplete: ranking.isPoolComplete,
      standings: ranking.standings.map((standing) => toLiveStandingView(standing, context)),
      matches: matches
        .filter((match) => match.poolId === pool.id)
        .map((match) => toLiveMatchView(match, context)),
    };
  });
}

async function toLiveBracketView(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
  matches: readonly MatchRecord[],
  context: MatchViewContext,
): Promise<LiveBracketView> {
  const bracketMatches = matches.filter((match) => match.bracketId === bracket.id);
  const trees =
    bracket.status === 'ACTIF' ? await loadTreeStates(repositories, tournamentId, bracket) : [];
  return {
    id: bracket.id,
    name: bracket.name,
    format: bracket.format,
    status: bracket.status,
    playedMatchCount: bracketMatches.filter((match) => match.status === 'TERMINE').length,
    totalMatchCount: bracketMatches.length,
    trees: trees.map((tree) => toBracketTreeView(tree, context)),
  };
}

function toLiveMatchView(match: MatchRecord, context: MatchViewContext): LiveMatchView {
  return {
    matchId: match.id,
    bracketName: requireBracket(match, context).name,
    poolName: poolNameOf(match, context),
    status: match.status,
    tableNumber: match.tableNumber,
    player1: toPlayerView(match.player1Id, context),
    player2: toPlayerView(match.player2Id, context),
    sets: match.sets,
    winnerId: match.winnerId,
    forfeitedPlayerId: match.forfeitedPlayerId,
    startedAt: match.startedAt,
  };
}
