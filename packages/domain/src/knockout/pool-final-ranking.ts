import type { PoolRanking } from '../pools/pool-ranking';
import type { PlaceRange } from './knockout-types';

export interface PoolFinalRankingEntry {
  readonly playerId: string;
  readonly places: PlaceRange;
  readonly isTieUnresolved: boolean;
}

/** Classement final d'une poule unique ; les joueurs d'une égalité non résolue partagent un intervalle. */
export function computePoolFinalRanking(ranking: PoolRanking): PoolFinalRankingEntry[] {
  const indexByPlayer = new Map(
    ranking.standings.map((standing, index) => [standing.playerId, index]),
  );
  const tieRanges = new Map<string, PlaceRange>();
  for (const tie of ranking.unresolvedTies) {
    const firstIndex = Math.min(...tie.map((playerId) => indexByPlayer.get(playerId) as number));
    const range = { from: firstIndex + 1, to: firstIndex + tie.length };
    tie.forEach((playerId) => tieRanges.set(playerId, range));
  }
  return ranking.standings.map((standing, index) => {
    const tieRange = tieRanges.get(standing.playerId);
    return {
      playerId: standing.playerId,
      places: tieRange ?? { from: index + 1, to: index + 1 },
      isTieUnresolved: tieRange !== undefined,
    };
  });
}
