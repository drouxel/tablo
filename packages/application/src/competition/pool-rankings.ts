import {
  rankPool,
  type PoolMatchResult,
  type PoolRanking,
  type PoolStanding,
  type SetScore,
} from '@tablo/domain';
import { toPlayerView, type MatchViewContext } from './match-views';
import type { MatchRecord, PoolRecord } from './ports/competition-ports';

export interface LiveStandingView extends PoolStanding {
  readonly displayName: string;
}

export interface PoolRankingView {
  readonly poolId: string;
  readonly name: string;
  readonly isComplete: boolean;
  readonly standings: readonly LiveStandingView[];
  readonly unresolvedTieGroups: readonly (readonly string[])[];
  readonly tieOrder: readonly string[];
}

/** Classe une poule à partir de ses matchs terminés et de l'ordre d'égalité choisi par le juge-arbitre. */
export function rankPoolOfBracket(pool: PoolRecord, matches: readonly MatchRecord[]): PoolRanking {
  return rankPool({
    playerIds: pool.playerIds,
    matches: matches.filter((match) => match.poolId === pool.id).flatMap(toPoolMatchResults),
    manualTieOrder: pool.tieOrder,
  });
}

export function toLiveStandingView(
  standing: PoolStanding,
  context: MatchViewContext,
): LiveStandingView {
  return { ...standing, displayName: toPlayerView(standing.playerId, context).displayName };
}

export function toPoolRankingView(
  pool: PoolRecord,
  ranking: PoolRanking,
  context: MatchViewContext,
): PoolRankingView {
  return {
    poolId: pool.id,
    name: `Poule ${pool.name}`,
    isComplete: ranking.isPoolComplete,
    standings: ranking.standings.map((standing) => toLiveStandingView(standing, context)),
    unresolvedTieGroups: ranking.unresolvedTies,
    tieOrder: pool.tieOrder,
  };
}

function toPoolMatchResults(match: MatchRecord): PoolMatchResult[] {
  if (match.status !== 'TERMINE' || match.player1Id === null || match.player2Id === null) {
    return [];
  }
  if (match.forfeitedPlayerId !== null) {
    return [
      {
        kind: 'FORFEIT',
        player1Id: match.player1Id,
        player2Id: match.player2Id,
        forfeitedPlayerId: match.forfeitedPlayerId,
      },
    ];
  }
  return [
    {
      kind: 'PLAYED',
      player1Id: match.player1Id,
      player2Id: match.player2Id,
      sets: match.sets as readonly SetScore[],
    },
  ];
}
